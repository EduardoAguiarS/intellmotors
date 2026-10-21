-- 0005_logic.sql — funções, triggers e pg_cron

-- 1) stock só muda via inventory_movements
create or replace function apply_inventory_movement() returns trigger language plpgsql as $$
begin
  update product_variants set stock = stock + new.quantity where id = new.variant_id;
  return new;
end $$;
create trigger inventory_apply after insert on inventory_movements
  for each row execute function apply_inventory_movement();

-- 2) criar pedido a partir do carrinho, com reserva atômica de estoque
--    chamado pela aplicação (rpc autenticado); recalcula tudo no servidor
create or replace function create_order(
  p_delivery delivery_method,
  p_cep text,
  p_coupon_code text default null,
  p_release_token text default null,
  p_reserve_minutes int default 30
) returns orders language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_cart carts;
  v_profile profiles;
  v_area service_areas;
  v_token sale_release_tokens;
  v_coupon coupons;
  v_order orders;
  v_subtotal int := 0; v_discount int := 0; v_fee int := 0;
  r record;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;

  select * into v_profile from profiles where id = v_user;
  if v_profile.cpf is null or v_profile.birth_date is null or v_profile.whatsapp is null then
    raise exception 'profile_incomplete';
  end if;

  select * into v_cart from carts where user_id = v_user;
  if v_cart.id is null or not exists (select 1 from cart_items where cart_id = v_cart.id) then
    raise exception 'cart_empty';
  end if;

  -- área atendida ou token de liberação
  if p_delivery = 'delivery' then
    if p_release_token is not null then
      select * into v_token from sale_release_tokens
        where token = p_release_token and used_at is null and expires_at > now();
      if v_token.id is null then raise exception 'release_token_invalid'; end if;
      v_fee := v_token.delivery_fee_cents;
    else
      v_area := find_service_area(p_cep);
      if v_area.id is null then raise exception 'cep_not_served'; end if;
      v_fee := v_area.delivery_fee_cents;
    end if;
  end if;

  -- reserva item a item (lock na variação evita corrida)
  for r in
    select ci.variant_id, ci.quantity, v.price_cents, v.promo_price_cents,
           v.name as vname, p.name as pname
    from cart_items ci
    join product_variants v on v.id = ci.variant_id
    join products p on p.id = v.product_id
    where ci.cart_id = v_cart.id
    for update of v
  loop
    if (select stock - reserved from product_variants where id = r.variant_id) < r.quantity then
      raise exception 'insufficient_stock:%', r.variant_id;
    end if;
    v_subtotal := v_subtotal + coalesce(r.promo_price_cents, r.price_cents) * r.quantity;
  end loop;

  -- cupom
  if p_coupon_code is not null then
    select * into v_coupon from coupons where code = upper(p_coupon_code) and active
      and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now());
    if v_coupon.id is null then raise exception 'coupon_invalid'; end if;
    if v_coupon.max_uses is not null and
       (select count(*) from coupon_redemptions cr join orders o on o.id = cr.order_id
         where cr.coupon_id = v_coupon.id and o.status not in ('cancelled','expired')) >= v_coupon.max_uses then
      raise exception 'coupon_exhausted';
    end if;
    if (select count(*) from coupon_redemptions cr join orders o on o.id = cr.order_id
         where cr.coupon_id = v_coupon.id and cr.user_id = v_user
           and o.status not in ('cancelled','expired')) >= v_coupon.max_uses_per_user then
      raise exception 'coupon_user_limit';
    end if;
    if v_subtotal < v_coupon.min_subtotal_cents then raise exception 'coupon_min_subtotal'; end if;
    v_discount := case v_coupon.kind
      when 'percent' then (v_subtotal * v_coupon.value) / 100
      else least(v_coupon.value, v_subtotal) end;
  end if;

  insert into orders (user_id, delivery, service_area_id, address, customer, subtotal_cents,
                      discount_cents, delivery_fee_cents, total_cents, coupon_id,
                      release_token_id, reserved_until)
  values (v_user, p_delivery, v_area.id,
    jsonb_build_object('cep', v_profile.cep, 'street', v_profile.street, 'number', v_profile.number,
                       'complement', v_profile.complement, 'district', v_profile.district,
                       'city', v_profile.city, 'state', v_profile.state),
    jsonb_build_object('name', v_profile.full_name, 'cpf', v_profile.cpf, 'whatsapp', v_profile.whatsapp),
    v_subtotal, v_discount, v_fee, v_subtotal - v_discount + v_fee,
    v_coupon.id, v_token.id,
    now() + make_interval(mins => p_reserve_minutes))
  returning * into v_order;

  insert into order_items (order_id, variant_id, product_name, variant_name, unit_price_cents, quantity)
  select v_order.id, ci.variant_id, p.name, v.name, coalesce(v.promo_price_cents, v.price_cents), ci.quantity
  from cart_items ci join product_variants v on v.id = ci.variant_id join products p on p.id = v.product_id
  where ci.cart_id = v_cart.id;

  update product_variants v set reserved = reserved + ci.quantity
    from cart_items ci where ci.cart_id = v_cart.id and ci.variant_id = v.id;

  insert into inventory_movements (variant_id, quantity, reason, order_id, actor)
  select variant_id, 0, 'reserve', v_order.id, v_user from cart_items where cart_id = v_cart.id;

  if v_coupon.id is not null then
    insert into coupon_redemptions (coupon_id, order_id, user_id) values (v_coupon.id, v_order.id, v_user);
  end if;
  if v_token.id is not null then
    update sale_release_tokens set used_at = now() where id = v_token.id;
  end if;

  delete from cart_items where cart_id = v_cart.id;
  update carts set coupon_id = null where id = v_cart.id;
  return v_order;
end $$;

-- 3) confirmar pagamento: reserva vira baixa definitiva (chamado pelo webhook ou pelo admin)
create or replace function mark_order_paid(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update orders set status = 'paid', paid_at = now(), reserved_until = null
    where id = p_order and status = 'awaiting_payment';
  if not found then return; end if;   -- idempotente
  update product_variants v set reserved = reserved - oi.quantity
    from order_items oi where oi.order_id = p_order and oi.variant_id = v.id;
  insert into inventory_movements (variant_id, quantity, reason, order_id)
    select variant_id, -quantity, 'sale', p_order from order_items where order_id = p_order;
end $$;

-- 4) devolver reserva: cancelamento, recusa do gateway ou expiração
create or replace function release_order_stock(p_order uuid, p_status order_status) returns void
language plpgsql security definer set search_path = public as $$
begin
  update orders set status = p_status, reserved_until = null
    where id = p_order and status = 'awaiting_payment';
  if not found then return; end if;
  update product_variants v set reserved = reserved - oi.quantity
    from order_items oi where oi.order_id = p_order and oi.variant_id = v.id;
  insert into inventory_movements (variant_id, quantity, reason, order_id)
    select variant_id, 0, 'release', p_order from order_items where order_id = p_order;
end $$;

-- 5) expiração automática (a cada 5 min)
create or replace function expire_stale_orders() returns int language plpgsql as $$
declare n int := 0; r record;
begin
  for r in select id from orders where status = 'awaiting_payment' and reserved_until < now() loop
    perform release_order_stock(r.id, 'expired'); n := n + 1;
  end loop;
  update sale_release_requests set status = 'expired'
    where status = 'released' and id in (
      select request_id from sale_release_tokens where expires_at < now() and used_at is null);
  return n;
end $$;
select cron.schedule('expire-stale-orders', '*/5 * * * *', $$select expire_stale_orders()$$);

-- 6) avise-me: quando available passa de 0 para >0, enfileira notificação
--    (a Edge Function 'notify-stock' lê stock_alerts com notified_at null via webhook de banco)
create or replace function stock_back_in() returns trigger language plpgsql as $$
begin
  if (old.stock - old.reserved) <= 0 and (new.stock - new.reserved) > 0 then
    perform pg_notify('stock_back', new.id::text);
  end if;
  return new;
end $$;
create trigger variant_stock_back after update of stock, reserved on product_variants
  for each row execute function stock_back_in();

-- Pagamento "combinar com o vendedor": create_order é chamado com p_reserve_minutes = 1440 (24 h);
-- o admin confirma pelo CMS chamando mark_order_paid com payments.confirmed_by preenchido.
