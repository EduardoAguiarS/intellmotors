-- 0043: MULTILOJA · etapa 4b. Checkout da LOJA DO CARRINHO.
--
-- O carrinho já guarda a loja (carts.store_id, 0030) e o create_order já reserva no estoque dela (0031).
-- Faltava o cálculo do checkout (checkout_calc) usar a mesma loja. Agora:
--   - estoque conferido no saldo DA LOJA (store_stock), não no número geral da variação;
--   - frete: procura o CEP nas áreas DA LOJA; se ela não entrega e OUTRA loja que vende pelo site entrega,
--     devolve essa outra loja (o site oferece "Comprar em …");
--   - retirada: só se a loja aceita retirada;
--   - cupom só de algumas lojas (coupon_stores): recusado nas outras ("coupon_store");
--   - link de liberação: só vale na loja do pedido de liberação.
-- Loja do carrinho inválida (desativada ou fora do site) = loja principal.
-- O resto do cálculo (preço, Pix, parcelas, cupom, frete grátis) é igual à 0018.

create or replace function checkout_calc(
  p_user uuid,
  p_delivery delivery_method,
  p_cep text,
  p_coupon_code text,
  p_release_token text,
  p_payment payment_method
) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s store_settings;
  v_cart uuid;
  v_store uuid;
  v_store_row stores;
  v_area service_areas;
  v_other_area service_areas; v_other stores;
  v_token_id uuid; v_request_id uuid; v_req_cep text; v_token_fee int;
  v_coupon coupons; v_coupon_id uuid; v_coupon_error text;
  v_cep text := regexp_replace(coalesce(p_cep, ''), '\D', '', 'g');
  v_subtotal int := 0; v_pix_base numeric := 0;
  v_elig_sub int := 0; v_elig_pix numeric := 0;
  v_discount int := 0; v_pix int := 0; v_pix_potential int := 0;
  v_fee int := 0; v_fee_reason text; v_extra int := 0; v_any_free boolean := false; v_free_missing int;
  v_max int := 24; v_free int := 24;
  v_items jsonb := '[]'::jsonb;
  v_errors text[] := '{}';
  v_cep_status text;
  v_coupon_dropped boolean := false;
  r record;
  v_line int; v_pmax int; v_pct numeric; v_eligible boolean;
begin
  select * into s from store_settings where id = 1;
  select id, store_id into v_cart, v_store from carts where user_id = p_user;

  -- loja do carrinho: precisa estar ativa e vendendo pelo site; senão, a principal
  select * into v_store_row from stores where id = v_store and active and online;
  if v_store_row.id is null then
    select * into v_store_row from stores where id = default_store_id();
  end if;
  v_store := v_store_row.id;

  if nullif(trim(p_coupon_code), '') is not null then
    select * into v_coupon from coupons
      where code = upper(trim(p_coupon_code)) and active
        and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now());
    if v_coupon.id is null then
      v_coupon_error := 'coupon_invalid';
    elsif exists (select 1 from coupon_stores cs where cs.coupon_id = v_coupon.id)
          and not exists (select 1 from coupon_stores cs where cs.coupon_id = v_coupon.id and cs.store_id = v_store) then
      v_coupon_error := 'coupon_store'; -- cupom só de outra(s) loja(s)
    elsif v_coupon.max_uses is not null and (
        select count(*) from coupon_redemptions cr join orders o on o.id = cr.order_id
        where cr.coupon_id = v_coupon.id and o.status not in ('cancelled','expired')) >= v_coupon.max_uses then
      v_coupon_error := 'coupon_exhausted';
    elsif v_coupon.max_uses_per_user is not null and (
        select count(*) from coupon_redemptions cr join orders o on o.id = cr.order_id
        where cr.coupon_id = v_coupon.id and cr.user_id = p_user and o.status not in ('cancelled','expired')) >= v_coupon.max_uses_per_user then
      v_coupon_error := 'coupon_user_limit';
    end if;
  end if;

  for r in
    select ci.variant_id, ci.quantity, v.name as vname, v.price_cents, v.promo_price_cents,
           coalesce(ss.stock, 0) as stock, coalesce(ss.reserved, 0) as reserved, coalesce(v.active, true) as vactive,
           p.id as pid, p.category_id, p.name as pname, coalesce(p.active, true) as pactive,
           p.pix_discount_pct, p.max_installments, p.interest_free_installments,
           p.free_shipping, p.shipping_extra_cents, coalesce(p.binho_pick, false) as binho_pick
    from cart_items ci
    join product_variants v on v.id = ci.variant_id
    join products p on p.id = v.product_id
    left join store_stock ss on ss.variant_id = ci.variant_id and ss.store_id = v_store  -- saldo DA LOJA
    where ci.cart_id = v_cart
    order by p.name, v.name
  loop
    if not r.vactive or not r.pactive or (r.stock - r.reserved) < r.quantity then
      v_errors := array_append(v_errors, 'insufficient_stock:' || r.variant_id);
    end if;
    v_line := coalesce(r.promo_price_cents, r.price_cents) * r.quantity;
    v_pct := coalesce(r.pix_discount_pct, s.pix_discount_pct);
    v_pmax := coalesce(r.max_installments, s.max_installments);
    v_subtotal := v_subtotal + v_line;
    v_pix_base := v_pix_base + v_line * v_pct / 100;
    v_max := least(v_max, v_pmax);
    v_free := least(v_free, coalesce(r.interest_free_installments, s.interest_free_installments), v_pmax);
    v_any_free := v_any_free or r.free_shipping;
    v_extra := v_extra + r.shipping_extra_cents * r.quantity;

    v_eligible := coalesce(v_coupon.id is not null and v_coupon_error is null and (
        v_coupon.scope::text = 'all'
        or (v_coupon.scope::text = 'category' and r.category_id = v_coupon.category_id)
        or (v_coupon.scope::text = 'product' and r.pid = v_coupon.product_id
            and (v_coupon.variant_id is null or r.variant_id = v_coupon.variant_id))
        or (v_coupon.scope::text = 'binho' and r.binho_pick)), false);
    if v_eligible then
      v_elig_sub := v_elig_sub + v_line;
      v_elig_pix := v_elig_pix + v_line * v_pct / 100;
    end if;

    v_items := v_items || jsonb_build_object(
      'variant_id', r.variant_id, 'product_name', r.pname, 'variant_name', r.vname,
      'unit_price_cents', coalesce(r.promo_price_cents, r.price_cents), 'quantity', r.quantity,
      'available', greatest(r.stock - r.reserved, 0), 'coupon_eligible', v_eligible);
  end loop;

  if v_coupon.id is not null and v_coupon_error is null then
    if v_elig_sub = 0 then
      v_coupon_error := 'coupon_not_applicable';
    elsif v_elig_sub < coalesce(v_coupon.min_subtotal_cents, 0) then
      v_coupon_error := 'coupon_min_subtotal';
    else
      v_coupon_id := v_coupon.id;
      v_discount := case v_coupon.kind
        when 'percent' then (v_elig_sub * v_coupon.value) / 100
        else least(v_coupon.value, v_elig_sub) end;
    end if;
  end if;
  if v_coupon_error is not null then v_errors := array_append(v_errors, v_coupon_error); end if;

  if p_delivery = 'pickup' and v_store_row.pickup_enabled is false then
    v_errors := array_append(v_errors, 'pickup_unavailable');
  end if;

  if p_delivery = 'delivery' then
    if nullif(p_release_token, '') is not null then
      select t.id, t.request_id, t.delivery_fee_cents, rq.cep
        into v_token_id, v_request_id, v_token_fee, v_req_cep
      from sale_release_tokens t
      join sale_release_requests rq on rq.id = t.request_id
      where t.token = p_release_token and t.used_at is null and t.expires_at > now()
        and rq.user_id = p_user and rq.status = 'released'
        and rq.store_id = v_store;                       -- a liberação é da loja que combinou
      if v_token_id is null then
        v_errors := array_append(v_errors, 'release_token_invalid'); v_cep_status := 'not_served';
      elsif regexp_replace(v_req_cep, '\D', '', 'g') <> v_cep then
        v_errors := array_append(v_errors, 'release_cep_mismatch'); v_cep_status := 'released';
      else
        v_cep_status := 'released';
      end if;
    elsif length(v_cep) <> 8 then
      v_errors := array_append(v_errors, 'cep_invalid'); v_cep_status := 'invalid';
    else
      v_area := find_service_area(v_cep, v_store);
      if v_area.id is null then
        v_errors := array_append(v_errors, 'cep_not_served'); v_cep_status := 'not_served';
        -- outra loja que vende pelo site entrega nesse CEP? (o site oferece "Comprar em …")
        select a.* into v_other_area
        from service_areas a join stores st on st.id = a.store_id
        where a.active and st.active and st.online and st.id <> v_store
          and v_cep between a.cep_start and a.cep_end
        order by (a.cep_end::bigint - a.cep_start::bigint) asc, st.sort_order
        limit 1;
        if v_other_area.id is not null then
          select * into v_other from stores where id = v_other_area.store_id;
        end if;
      else
        v_cep_status := 'served';
      end if;
    end if;
  end if;

  if s.pix_stacks_with_coupon or v_discount = 0 then
    v_pix_potential := greatest(round(v_pix_base - case when v_elig_sub > 0 then v_discount * v_elig_pix / v_elig_sub else 0 end), 0)::int;
  else
    v_pix_potential := greatest(round(v_pix_base)::int - v_discount, 0);
  end if;

  if p_payment = 'mercadopago_pix' then
    if s.pix_stacks_with_coupon or v_discount = 0 then
      v_pix := v_pix_potential;
    elsif round(v_pix_base)::int > v_discount then
      v_pix := round(v_pix_base)::int; v_discount := 0; v_coupon_id := null; v_coupon_dropped := true;
    end if;
  end if;

  if v_cep_status = 'released' and v_token_id is not null then
    v_fee := v_token_fee; v_fee_reason := 'release';
  elsif v_cep_status = 'served' then
    if v_any_free then
      v_fee := 0; v_fee_reason := 'free_product';
    elsif v_area.free_above_cents is not null and (v_subtotal - v_discount) >= v_area.free_above_cents then
      v_fee := 0; v_fee_reason := 'free_threshold';
    else
      v_fee := v_area.delivery_fee_cents + v_extra;
      if v_area.free_above_cents is not null then
        v_free_missing := v_area.free_above_cents - (v_subtotal - v_discount);
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'items', v_items,
    'errors', to_jsonb(v_errors),
    'subtotal', v_subtotal,
    'discount', v_discount,
    'coupon_id', v_coupon_id,
    'coupon_code', case when v_coupon_id is not null then v_coupon.code end,
    'coupon_scope', case when v_coupon_id is not null then v_coupon.scope end,
    'coupon_eligible_subtotal', v_elig_sub,
    'coupon_dropped', v_coupon_dropped,
    'pix_discount', v_pix,
    'pix_potential', v_pix_potential,
    'fee', v_fee,
    'fee_reason', v_fee_reason,
    'area_fee', v_area.delivery_fee_cents,
    'shipping_extra', case when v_cep_status = 'served' then v_extra else 0 end,
    'free_above', v_area.free_above_cents,
    'free_missing', v_free_missing,
    'total', greatest(v_subtotal - v_discount - v_pix + v_fee, 0),
    'cep_status', v_cep_status,
    'area_id', v_area.id,
    'area_name', v_area.name,
    'token_id', v_token_id,
    'request_id', v_request_id,
    'max_installments', case when v_subtotal > 0 then v_max end,
    'interest_free', case when v_subtotal > 0 then v_free end,
    'min_installment_cents', s.min_installment_cents,
    'reserve_minutes', case when p_payment = 'seller_direct' then s.seller_direct_hours * 60 else s.reserve_minutes end,
    -- multiloja
    'store_id', v_store,
    'store_name', v_store_row.name,
    'store_pickup', coalesce(v_store_row.pickup_enabled, true),
    'other_store_id', v_other.id,
    'other_store_name', v_other.name,
    'other_store_fee', v_other_area.delivery_fee_cents
  );
end $$;

revoke execute on function checkout_calc(uuid, delivery_method, text, text, text, payment_method) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- create_order: mesma regra de loja do checkout_calc (loja do carrinho, se ativa e vendendo pelo site;
-- senão a principal). Igual à 0031 nas demais partes.
-- ------------------------------------------------------------------
create or replace function create_order(
  p_delivery delivery_method,
  p_payment payment_method,
  p_coupon_code text default null,
  p_release_token text default null
) returns orders language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_profile profiles;
  v_store uuid;
  q jsonb;
  v_err text;
  v_order orders;
  v_items int;
  v_reserved int;
begin
  if v_user is null then raise exception 'not_authenticated'; end if;

  select * into v_profile from profiles where id = v_user;
  if v_profile.id is null or v_profile.full_name is null or v_profile.cpf is null
     or v_profile.birth_date is null or v_profile.whatsapp is null then
    raise exception 'profile_incomplete';
  end if;
  if p_delivery = 'delivery' and (v_profile.cep is null or v_profile.street is null or v_profile.number is null
     or v_profile.city is null or v_profile.state is null) then
    raise exception 'address_incomplete';
  end if;

  -- loja do pedido = loja do carrinho, se ativa e vendendo pelo site; senão a principal (igual ao checkout_calc)
  select st.id into v_store
  from carts c join stores st on st.id = c.store_id and st.active and st.online
  where c.user_id = v_user;
  v_store := coalesce(v_store, default_store_id());

  -- trava o estoque da loja: dois clientes não reservam a última unidade ao mesmo tempo
  perform 1 from product_variants
    where id in (select ci.variant_id from cart_items ci join carts c on c.id = ci.cart_id where c.user_id = v_user)
    for update;
  perform 1 from store_stock
    where store_id = v_store
      and variant_id in (select ci.variant_id from cart_items ci join carts c on c.id = ci.cart_id where c.user_id = v_user)
    for update;

  q := checkout_calc(v_user, p_delivery, v_profile.cep, p_coupon_code, p_release_token, p_payment);
  if jsonb_array_length(q->'items') = 0 then raise exception 'cart_empty'; end if;
  v_err := q->'errors'->>0;
  if v_err is not null then raise exception '%', v_err; end if;
  v_store := coalesce((q->>'store_id')::uuid, v_store);

  insert into orders (
    user_id, store_id, status, delivery, service_area_id, address, customer,
    subtotal_cents, discount_cents, delivery_fee_cents, total_cents, coupon_id, release_token_id,
    reserved_until, payment_method, pix_discount_cents, max_installments, interest_free_installments)
  values (
    v_user, v_store, 'awaiting_payment', p_delivery, (q->>'area_id')::uuid,
    case when p_delivery = 'delivery' then
      jsonb_build_object('cep', v_profile.cep, 'street', v_profile.street, 'number', v_profile.number,
        'complement', v_profile.complement, 'district', v_profile.district, 'city', v_profile.city, 'state', v_profile.state)
    else jsonb_build_object('pickup', true) end,
    jsonb_build_object('name', v_profile.full_name, 'cpf', v_profile.cpf, 'whatsapp', v_profile.whatsapp,
      'birth_date', v_profile.birth_date, 'email', (select email from auth.users where id = v_user)),
    (q->>'subtotal')::int, (q->>'discount')::int, (q->>'fee')::int, (q->>'total')::int,
    (q->>'coupon_id')::uuid, (q->>'token_id')::uuid,
    now() + make_interval(mins => (q->>'reserve_minutes')::int),
    p_payment, (q->>'pix_discount')::int, (q->>'max_installments')::int, (q->>'interest_free')::int)
  returning * into v_order;

  insert into order_items (order_id, variant_id, product_name, variant_name, unit_price_cents, quantity)
  select v_order.id, (i->>'variant_id')::uuid, i->>'product_name', i->>'variant_name',
         (i->>'unit_price_cents')::int, (i->>'quantity')::int
  from jsonb_array_elements(q->'items') i;

  -- reserva na loja; se faltar a linha da loja ou o saldo, o pedido inteiro é desfeito
  update store_stock s set reserved = s.reserved + oi.quantity, updated_at = now()
  from order_items oi
  where oi.order_id = v_order.id and s.variant_id = oi.variant_id and s.store_id = v_store
    and s.stock - s.reserved >= oi.quantity;
  get diagnostics v_reserved = row_count;
  select count(*) into v_items from order_items where order_id = v_order.id;
  if v_reserved <> v_items then
    raise exception 'insufficient_stock:%',
      (select oi.variant_id from order_items oi
         left join store_stock s on s.variant_id = oi.variant_id and s.store_id = v_store
       where oi.order_id = v_order.id and (s.variant_id is null or s.stock - s.reserved < oi.quantity) limit 1);
  end if;

  insert into inventory_movements (variant_id, quantity, reason, order_id, actor, note, store_id)
    select variant_id, 0, 'reserve', v_order.id, v_user, 'reserva de ' || quantity || ' un.', v_store
    from order_items where order_id = v_order.id;

  if v_order.coupon_id is not null then
    insert into coupon_redemptions (coupon_id, order_id, user_id) values (v_order.coupon_id, v_order.id, v_user);
  end if;

  if v_order.release_token_id is not null then
    update sale_release_tokens set used_at = now() where id = v_order.release_token_id;
    update sale_release_requests set status = 'used' where id = (q->>'request_id')::uuid;
  end if;

  insert into payments (order_id, method, amount_cents) values (v_order.id, p_payment, v_order.total_cents);

  delete from cart_items where cart_id = (select id from carts where user_id = v_user);
  return v_order;
end $$;

revoke execute on function create_order(delivery_method, payment_method, text, text) from public, anon;
grant  execute on function create_order(delivery_method, payment_method, text, text) to authenticated;
