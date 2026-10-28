-- 0044: MULTILOJA · etapa 4c. Avise-me e avisos de estoque da equipe POR LOJA.
--
-- Antes: os dois olhavam o número geral da variação (product_variants), que desde a 0038 é o da loja principal.
-- Uma entrada na Bataguassu não avisava ninguém; um "esgotou" só existia para a principal.
-- Agora olham o estoque de cada loja (store_stock):
--   - Avise-me: o cliente pede o aviso NA LOJA que o site está mostrando (stock_alerts.store_id) e é avisado
--     quando o produto chega NELA. O mesmo e-mail pode pedir o aviso em mais de uma loja.
--   - Equipe: "🚫 Esgotou" e "📉 Estoque baixo" de cada loja, só para quem trabalha nela (notify_staff com a loja).
--     O mínimo é o da loja (store_stock.min_stock) ou, vazio, o da variação.
-- Variação ou produto inativo não disparam nada. Reativar uma variação avisa quem espera nas lojas que têm saldo.

-- ------------------------------------------------------------------
-- Avise-me: um pedido por e-mail, variação E loja
-- ------------------------------------------------------------------
alter table stock_alerts drop constraint if exists stock_alerts_variant_id_email_key;
drop index if exists stock_alerts_variant_email_store_key;
create unique index stock_alerts_variant_email_store_key on stock_alerts (variant_id, email, store_id);

-- avisa quem espera esta variação nesta loja (uma notificação por pessoa); usado pelos dois gatilhos abaixo
create or replace function notify_stock_alerts(p_variant uuid, p_store uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v product_variants;
  p products;
  v_store stores;
  v_label text;
begin
  select * into v from product_variants where id = p_variant;
  if v.id is null or v.active is false then return; end if;
  select * into p from products where id = v.product_id;
  if p.id is null or p.active is false then return; end if;
  select * into v_store from stores where id = p_store;

  v_label := p.name || case when v.name <> 'Padrão' then ' (' || v.name || ')' else '' end;

  with targets as (
    select a.id, coalesce(a.user_id, u.id) as uid
    from stock_alerts a
    left join auth.users u on a.user_id is null and lower(u.email) = lower(a.email)
    where a.variant_id = p_variant and a.store_id = p_store and a.notified_at is null
  ), sent as (
    insert into notifications (user_id, kind, title, body, link)
    select distinct uid, 'stock', 'Voltou ao estoque!',
           v_label || ' está disponível de novo' || coalesce(' na ' || v_store.name, '') || '. Garanta o seu antes que acabe.',
           '/produto/' || p.slug || '?v=' || p_variant
    from targets where uid is not null
    returning 1
  )
  update stock_alerts set notified_at = now()
  where id in (select id from targets where uid is not null);
end $$;
revoke execute on function notify_stock_alerts(uuid, uuid) from public, anon, authenticated;

-- estoque da loja passou de "sem disponível" para "com disponível" (entrada, ajuste, pedido expirado/cancelado)
create or replace function store_stock_notify_back() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old int := case when tg_op = 'INSERT' then 0 else old.stock - old.reserved end;
  v_new int := new.stock - new.reserved;
begin
  begin
    if v_old <= 0 and v_new > 0 then
      perform notify_stock_alerts(new.variant_id, new.store_id);
    end if;
  exception when others then
    raise warning 'avise-me (loja %): %', new.store_id, sqlerrm; -- nunca derruba a movimentação de estoque
  end;
  return new;
end $$;

drop trigger if exists store_stock_notify_back on store_stock;
create trigger store_stock_notify_back after insert or update of stock, reserved on store_stock
  for each row execute function store_stock_notify_back();

-- variação reativada: avisa quem espera nas lojas que têm saldo
create or replace function notify_stock_back() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  begin
    if old.active is false and new.active is not false then
      for r in select store_id from store_stock where variant_id = new.id and stock - reserved > 0 loop
        perform notify_stock_alerts(new.id, r.store_id);
      end loop;
    end if;
  exception when others then
    raise warning 'avise-me (variação reativada): %', sqlerrm;
  end;
  return new;
end $$;

-- o gatilho antigo olhava o número geral (= loja principal); agora só a reativação passa por aqui
drop trigger if exists variant_notify_stock_back on product_variants;
create trigger variant_notify_stock_back after update of active on product_variants
  for each row execute function notify_stock_back();

-- ------------------------------------------------------------------
-- Equipe: esgotou / estoque baixo, por loja
-- ------------------------------------------------------------------
create or replace function staff_push_store_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old int := old.stock - old.reserved;
  v_new int := new.stock - new.reserved;
  v product_variants;
  p products;
  v_store stores;
  v_min int;
  v_label text;
  v_where text;
begin
  begin
    if v_new >= v_old then return new; end if;
    select * into v from product_variants where id = new.variant_id;
    if v.id is null or v.active is false then return new; end if;
    select * into p from products where id = v.product_id;
    if p.id is null or p.active is false then return new; end if;
    select * into v_store from stores where id = new.store_id;

    v_min := coalesce(new.min_stock, v.min_stock, 0);
    v_label := p.name || case when v.name <> 'Padrão' then ' (' || v.name || ')' else '' end;
    v_where := coalesce(' em ' || v_store.name, '');

    if v_old > 0 and v_new <= 0 then
      perform notify_staff('inventory', '🚫 Esgotou' || v_where || ': ' || v_label,
        case when new.reserved > 0 then 'Sem unidade disponível (' || new.reserved || ' reservada(s) em pedidos aguardando pagamento).'
             else 'Sem unidade disponível. Registre a entrada quando chegar.' end,
        '/admin/estoque?variante=' || new.variant_id || '#formulario', new.store_id);
    elsif v_min > 0 and v_old > v_min and v_new <= v_min then
      perform notify_staff('inventory', '📉 Estoque baixo' || v_where || ': ' || v_label,
        'Restam ' || v_new || ' disponível(is). Mínimo configurado: ' || v_min || '.',
        '/admin/estoque?variante=' || new.variant_id || '#formulario', new.store_id);
    end if;
  exception when others then
    raise warning 'push da equipe (estoque da loja %): %', new.store_id, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists store_stock_staff_push on store_stock;
create trigger store_stock_staff_push after update of stock, reserved on store_stock
  for each row execute function staff_push_store_stock();

-- o gatilho antigo (número geral = loja principal) sai: senão a principal avisaria duas vezes
drop trigger if exists product_variants_staff_push on product_variants;
