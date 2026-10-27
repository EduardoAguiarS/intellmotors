-- 0027: Avise-me pelo sininho.
--
-- Quando uma variação volta a ter unidade disponível (estava esgotada, agora tem), o banco cria
-- uma notificação no sininho de cada pessoa que pediu "Avise-me" e tem conta na loja:
--   - cadastro feito logado → avisa essa conta;
--   - cadastro feito sem login → avisa a conta que tiver o MESMO e-mail (se existir).
-- Cada cadastro é avisado uma vez só (notified_at). Quem não tem conta continua guardado
-- (notified_at vazio) para quando o envio por e-mail existir.
--
-- Vale para qualquer caminho que devolva estoque: entrada de mercadoria, ajuste, pedido expirado
-- ou cancelado, variação reativada. Produto ou variação inativos não disparam aviso.

-- o sininho passa a aceitar o tipo "stock"
alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check check (kind in ('order', 'support', 'stock'));

create or replace function notify_stock_back() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_product products;
  v_label text;
begin
  -- só quando passa de "sem disponível" para "com disponível"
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
    -- uma notificação por pessoa, mesmo que ela tenha se cadastrado com dois e-mails
    insert into notifications (user_id, kind, title, body, link)
    select distinct uid, 'stock', 'Voltou ao estoque!',
           v_label || ' está disponível de novo. Garanta o seu antes que acabe.',
           '/produto/' || v_product.slug || '?v=' || new.id
    from targets where uid is not null
    returning 1
  )
  update stock_alerts set notified_at = now()
  where id in (select id from targets where uid is not null);

  return new;
end $$;

drop trigger if exists variant_notify_stock_back on product_variants;
create trigger variant_notify_stock_back after update of stock, reserved, active on product_variants
  for each row execute function notify_stock_back();
