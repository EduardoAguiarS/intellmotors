-- 0029: aviso nunca derruba a operação principal.
--
-- Os gatilhos que geram avisos (0027 avise-me, 0028 push da equipe) rodam DENTRO da mesma operação
-- que os disparou: criar chamado, criar/pagar pedido, mexer no estoque. Se um aviso falhasse,
-- o banco desfazia tudo e, por exemplo, o chamado não era criado (bug visto em 27/10).
--
-- Agora cada gatilho roda num bloco protegido (BEGIN … EXCEPTION): se der erro, só o aviso é
-- descartado, fica um alerta (WARNING) no log do Postgres, e o chamado/pedido/estoque segue normal.
-- A lógica de cada aviso é a mesma da 0027/0028.
--
-- Causa do bug de 27/10: o endereço do site foi salvo no Vault sem "https://" e o pg_net recusou.
-- O envio agora completa o "https://" sozinho quando faltar.

-- ------------------------------------------------------------------
-- Envio: aceita o endereço do site com ou sem https://
-- ------------------------------------------------------------------
create or replace function dispatch_staff_push() returns bigint
language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text; v_request bigint;
begin
  if not exists (select 1 from staff_notifications where sent_at is null and created_at > now() - interval '1 day') then
    return null;
  end if;
  select trim(decrypted_secret) into v_url from vault.decrypted_secrets where name = 'site_url';
  select trim(decrypted_secret) into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if coalesce(v_url, '') = '' or coalesce(v_secret, '') = '' then return null; end if;
  if v_url !~* '^https?://' then v_url := 'https://' || v_url; end if;
  select net.http_post(
    url := rtrim(v_url, '/') || '/api/push/dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  ) into v_request;
  return v_request;
end $$;
revoke execute on function dispatch_staff_push() from public, anon, authenticated;

-- ------------------------------------------------------------------
-- Envio (chamada ao site): nunca bloqueia quem gravou o aviso
-- ------------------------------------------------------------------
create or replace function staff_notifications_dispatch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform dispatch_staff_push();
  exception when others then
    raise warning 'push da equipe: falha ao chamar o envio (%). A rotina de 1 em 1 minuto tenta de novo.', sqlerrm;
  end;
  return null;
end $$;

-- ------------------------------------------------------------------
-- Pedidos
-- ------------------------------------------------------------------
create or replace function staff_push_orders() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_who text;
begin
  begin
    if new.channel <> 'site' then return new; end if;
    v_who := coalesce(nullif(split_part(new.customer->>'name', ' ', 1), ''), 'Cliente');

    if tg_op = 'INSERT' and new.payment_method = 'seller_direct' then
      perform notify_staff('orders', '💬 Novo pedido para combinar #' || new.number,
        v_who || ' · ' || brl_text(new.total_cents) || ' · chame no WhatsApp para combinar o pagamento',
        '/admin/pedidos/' || new.id);
    elsif tg_op = 'UPDATE' and new.status = 'paid' and old.status is distinct from 'paid' then
      perform notify_staff('orders', '💰 Pedido pago #' || new.number,
        v_who || ' · ' || brl_text(new.total_cents) || ' · ' ||
          case when new.delivery = 'pickup' then 'retirada na loja' else 'entrega' end || ' · pode separar',
        '/admin/pedidos/' || new.id);
    end if;
  exception when others then
    raise warning 'push da equipe (pedido %): %', new.number, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Pagamento que precisa de atenção
-- ------------------------------------------------------------------
create or replace function staff_push_payment_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_number int;
begin
  begin
    if new.action not in ('payment.after_expiry', 'payment.amount_mismatch') or new.entity is distinct from 'orders' then return new; end if;
    select number into v_number from orders where id::text = new.entity_id;
    perform notify_staff('orders', '⚠️ Pagamento precisa de atenção #' || coalesce(v_number::text, '?'),
      case new.action
        when 'payment.after_expiry' then 'O pagamento caiu depois que o pedido expirou. Decida: refazer o pedido ou estornar.'
        else 'O valor pago é diferente do total do pedido. Confira no Mercado Pago.' end,
      '/admin/pedidos/' || new.entity_id);
  exception when others then
    raise warning 'push da equipe (auditoria %): %', new.action, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Suporte: chamado novo
-- ------------------------------------------------------------------
create or replace function staff_push_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform notify_staff('support', '🛠️ Novo chamado #' || new.number,
      coalesce(nullif(split_part(coalesce(new.name, ''), ' ', 1), ''), 'Cliente') || ' · ' ||
        case new.type::text when 'maintenance' then 'manutenção' when 'warranty' then 'garantia' when 'question' then 'dúvida' else 'outro assunto' end ||
        ' · ' || coalesce(new.description, ''),
      '/admin/suporte/' || new.id);
  exception when others then
    raise warning 'push da equipe (chamado %): %', new.number, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Suporte: cliente respondeu
-- ------------------------------------------------------------------
create or replace function staff_push_ticket_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare t support_tickets;
begin
  begin
    if new.author <> 'customer' then return new; end if;
    select * into t from support_tickets where id = new.ticket_id;
    if t.id is null or t.created_at > now() - interval '15 seconds' then return new; end if;
    perform notify_staff('support', '💬 Cliente respondeu o chamado #' || t.number,
      coalesce(nullif(left(new.body, 140), ''), '📷 Enviou foto(s)'),
      '/admin/suporte/' || t.id);
  exception when others then
    raise warning 'push da equipe (resposta de chamado): %', sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Liberação de venda
-- ------------------------------------------------------------------
create or replace function staff_push_release() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_sub int; v_name text;
begin
  begin
    select coalesce(sum((i->>'unit_price_cents')::int * (i->>'quantity')::int), 0) into v_sub from jsonb_array_elements(new.items) i;
    select split_part(full_name, ' ', 1) into v_name from profiles where id = new.user_id;
    perform notify_staff('releases', '📍 Entrega fora da área',
      coalesce(nullif(v_name, ''), 'Cliente') || ' · ' || coalesce(new.city || coalesce('/' || new.state, ''), 'CEP ' || new.cep) || ' · ' || brl_text(v_sub) || ' · responda pelo WhatsApp',
      '/admin/liberacoes');
  exception when others then
    raise warning 'push da equipe (liberação): %', sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Estoque: esgotou / chegou no mínimo
-- ------------------------------------------------------------------
create or replace function staff_push_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old int := old.stock - old.reserved;
  v_new int := new.stock - new.reserved;
  v_min int := coalesce(new.min_stock, 0);
  p products;
  v_label text;
begin
  begin
    if new.active is false or v_new >= v_old then return new; end if;
    select * into p from products where id = new.product_id;
    if p.id is null or p.active is false then return new; end if;
    v_label := p.name || case when new.name <> 'Padrão' then ' (' || new.name || ')' else '' end;

    if v_old > 0 and v_new <= 0 then
      perform notify_staff('inventory', '🚫 Esgotou: ' || v_label,
        case when new.reserved > 0 then 'Sem unidade disponível (' || new.reserved || ' reservada(s) em pedidos aguardando pagamento).'
             else 'Sem unidade disponível. Registre a entrada quando chegar.' end,
        '/admin/estoque?variante=' || new.id || '#formulario');
    elsif v_min > 0 and v_old > v_min and v_new <= v_min then
      perform notify_staff('inventory', '📉 Estoque baixo: ' || v_label,
        'Restam ' || v_new || ' disponível(is). Mínimo configurado: ' || v_min || '.',
        '/admin/estoque?variante=' || new.id || '#formulario');
    end if;
  exception when others then
    raise warning 'push da equipe (estoque): %', sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Avise-me pelo sininho (0027): mesma proteção (roda dentro da reserva de estoque do checkout)
-- ------------------------------------------------------------------
create or replace function notify_stock_back() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_product products;
  v_label text;
begin
  begin
    if not (
      (old.stock - old.reserved <= 0 or old.active is false)
      and new.stock - new.reserved > 0 and new.active is not false
    ) then
      return new;
    end if;

    select * into v_product from products where id = new.product_id;
    if v_product.id is null or v_product.active is false then return new; end if;

    v_label := v_product.name || case when new.name <> 'Padrão' then ' (' || new.name || ')' else '' end;

    with targets as (
      select a.id, coalesce(a.user_id, u.id) as uid
      from stock_alerts a
      left join auth.users u on a.user_id is null and lower(u.email) = lower(a.email)
      where a.variant_id = new.id and a.notified_at is null
    ), sent as (
      insert into notifications (user_id, kind, title, body, link)
      select distinct uid, 'stock', 'Voltou ao estoque!',
             v_label || ' está disponível de novo. Garanta o seu antes que acabe.',
             '/produto/' || v_product.slug || '?v=' || new.id
      from targets where uid is not null
      returning 1
    )
    update stock_alerts set notified_at = now()
    where id in (select id from targets where uid is not null);
  exception when others then
    raise warning 'avise-me (variação %): %', new.id, sqlerrm;
  end;
  return new;
end $$;
