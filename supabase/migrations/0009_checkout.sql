-- 0009_checkout.sql
-- Checkout: cálculo único (prévia = pedido), regras de Pix/parcelas, correções de segurança.

alter table orders
  add column payment_method payment_method,
  add column pix_discount_cents int not null default 0,
  add column max_installments int,
  add column interest_free_installments int;

-- ------------------------------------------------------------------
-- Cálculo do checkout. Usado pela prévia (checkout_quote) e por create_order,
-- então o total exibido é exatamente o total cobrado.
-- Recebe p_user: NÃO pode ser chamado pela API (revoke no fim do arquivo).
-- ------------------------------------------------------------------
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
  v_area service_areas;
  v_token_id uuid; v_request_id uuid; v_req_cep text; v_token_fee int;
  v_coupon coupons; v_coupon_id uuid;
  v_cep text := regexp_replace(coalesce(p_cep, ''), '\D', '', 'g');
  v_subtotal int := 0; v_pix_base numeric := 0; v_discount int := 0; v_pix int := 0; v_pix_potential int := 0; v_fee int := 0;
  v_max int := 24; v_free int := 24;
  v_items jsonb := '[]'::jsonb;
  v_errors text[] := '{}';
  v_cep_status text;
  v_coupon_dropped boolean := false;
  r record;
  v_line int; v_pmax int;
begin
  select * into s from store_settings where id = 1;
  select id into v_cart from carts where user_id = p_user;

  -- itens: preço atual, disponibilidade e regras de pagamento de cada produto
  for r in
    select ci.variant_id, ci.quantity, v.name as vname, v.price_cents, v.promo_price_cents,
           v.stock, v.reserved, coalesce(v.active, true) as vactive,
           p.name as pname, coalesce(p.active, true) as pactive,
           p.pix_discount_pct, p.max_installments, p.interest_free_installments
    from cart_items ci
    join product_variants v on v.id = ci.variant_id
    join products p on p.id = v.product_id
    where ci.cart_id = v_cart
    order by p.name, v.name
  loop
    if not r.vactive or not r.pactive or (r.stock - r.reserved) < r.quantity then
      v_errors := array_append(v_errors, 'insufficient_stock:' || r.variant_id);
    end if;
    v_line := coalesce(r.promo_price_cents, r.price_cents) * r.quantity;
    v_pmax := coalesce(r.max_installments, s.max_installments);
    v_subtotal := v_subtotal + v_line;
    v_pix_base := v_pix_base + v_line * coalesce(r.pix_discount_pct, s.pix_discount_pct) / 100;
    v_max := least(v_max, v_pmax);
    v_free := least(v_free, coalesce(r.interest_free_installments, s.interest_free_installments), v_pmax);
    v_items := v_items || jsonb_build_object(
      'variant_id', r.variant_id, 'product_name', r.pname, 'variant_name', r.vname,
      'unit_price_cents', coalesce(r.promo_price_cents, r.price_cents), 'quantity', r.quantity,
      'available', greatest(r.stock - r.reserved, 0));
  end loop;

  -- entrega: área atendida ou link de liberação (só do próprio cliente e do mesmo CEP)
  if p_delivery = 'delivery' then
    if nullif(p_release_token, '') is not null then
      select t.id, t.request_id, t.delivery_fee_cents, rq.cep
        into v_token_id, v_request_id, v_token_fee, v_req_cep
      from sale_release_tokens t
      join sale_release_requests rq on rq.id = t.request_id
      where t.token = p_release_token and t.used_at is null and t.expires_at > now()
        and rq.user_id = p_user and rq.status = 'released';
      if v_token_id is null then
        v_errors := array_append(v_errors, 'release_token_invalid'); v_cep_status := 'not_served';
      elsif regexp_replace(v_req_cep, '\D', '', 'g') <> v_cep then
        v_errors := array_append(v_errors, 'release_cep_mismatch'); v_cep_status := 'released';
      else
        v_fee := v_token_fee; v_cep_status := 'released';
      end if;
    elsif length(v_cep) <> 8 then
      v_errors := array_append(v_errors, 'cep_invalid'); v_cep_status := 'invalid';
    else
      v_area := find_service_area(v_cep);
      if v_area.id is null then
        v_errors := array_append(v_errors, 'cep_not_served'); v_cep_status := 'not_served';
      else
        v_fee := v_area.delivery_fee_cents; v_cep_status := 'served';
      end if;
    end if;
  end if;

  -- cupom (ordem do PRD: existe → ativo → validade → limite total → limite por cliente → mínimo)
  if nullif(trim(p_coupon_code), '') is not null then
    select * into v_coupon from coupons
      where code = upper(trim(p_coupon_code)) and active
        and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now());
    if v_coupon.id is null then
      v_errors := array_append(v_errors, 'coupon_invalid');
    elsif v_coupon.max_uses is not null and (
        select count(*) from coupon_redemptions cr join orders o on o.id = cr.order_id
        where cr.coupon_id = v_coupon.id and o.status not in ('cancelled','expired')) >= v_coupon.max_uses then
      v_errors := array_append(v_errors, 'coupon_exhausted');
    elsif v_coupon.max_uses_per_user is not null and (
        select count(*) from coupon_redemptions cr join orders o on o.id = cr.order_id
        where cr.coupon_id = v_coupon.id and cr.user_id = p_user and o.status not in ('cancelled','expired')) >= v_coupon.max_uses_per_user then
      v_errors := array_append(v_errors, 'coupon_user_limit');
    elsif v_subtotal < coalesce(v_coupon.min_subtotal_cents, 0) then
      v_errors := array_append(v_errors, 'coupon_min_subtotal');
    else
      v_coupon_id := v_coupon.id;
      v_discount := case v_coupon.kind
        when 'percent' then (v_subtotal * v_coupon.value) / 100
        else least(v_coupon.value, v_subtotal) end;
    end if;
  end if;

  -- Pix: por item; acumula com cupom ou vale o maior, conforme Configurações
  if s.pix_stacks_with_coupon or v_discount = 0 then
    v_pix_potential := coalesce(round(v_pix_base * (v_subtotal - v_discount) / nullif(v_subtotal, 0)), 0)::int;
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

  return jsonb_build_object(
    'items', v_items,
    'errors', to_jsonb(v_errors),
    'subtotal', v_subtotal,
    'discount', v_discount,
    'coupon_id', v_coupon_id,
    'coupon_code', case when v_coupon_id is not null then v_coupon.code end,
    'coupon_dropped', v_coupon_dropped,
    'pix_discount', v_pix,
    'pix_potential', v_pix_potential,
    'fee', v_fee,
    'total', greatest(v_subtotal - v_discount - v_pix + v_fee, 0),
    'cep_status', v_cep_status,
    'area_id', v_area.id,
    'area_name', v_area.name,
    'token_id', v_token_id,
    'request_id', v_request_id,
    'max_installments', case when v_subtotal > 0 then v_max end,
    'interest_free', case when v_subtotal > 0 then v_free end,
    'min_installment_cents', s.min_installment_cents,
    'reserve_minutes', case when p_payment = 'seller_direct' then s.seller_direct_hours * 60 else s.reserve_minutes end
  );
end $$;

-- Prévia para o cliente logado (sempre o próprio carrinho)
create or replace function checkout_quote(
  p_delivery delivery_method,
  p_payment payment_method,
  p_cep text default null,
  p_coupon_code text default null,
  p_release_token text default null
) returns jsonb language sql stable security definer set search_path = public as $$
  select checkout_calc(auth.uid(), p_delivery, p_cep, p_coupon_code, p_release_token, p_payment)
$$;

-- ------------------------------------------------------------------
-- create_order: nova assinatura (forma de pagamento entra; CEP vem do perfil salvo)
-- ------------------------------------------------------------------
drop function if exists create_order(delivery_method, text, text, text, int);

create or replace function create_order(
  p_delivery delivery_method,
  p_payment payment_method,
  p_coupon_code text default null,
  p_release_token text default null
) returns orders language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_profile profiles;
  q jsonb;
  v_err text;
  v_order orders;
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

  -- trava as variações do carrinho: dois clientes não reservam a última unidade ao mesmo tempo
  perform 1 from product_variants
    where id in (select ci.variant_id from cart_items ci join carts c on c.id = ci.cart_id where c.user_id = v_user)
    for update;

  q := checkout_calc(v_user, p_delivery, v_profile.cep, p_coupon_code, p_release_token, p_payment);
  if jsonb_array_length(q->'items') = 0 then raise exception 'cart_empty'; end if;
  v_err := q->'errors'->>0;
  if v_err is not null then raise exception '%', v_err; end if;

  insert into orders (
    user_id, status, delivery, service_area_id, address, customer,
    subtotal_cents, discount_cents, delivery_fee_cents, total_cents, coupon_id, release_token_id,
    reserved_until, payment_method, pix_discount_cents, max_installments, interest_free_installments)
  values (
    v_user, 'awaiting_payment', p_delivery, (q->>'area_id')::uuid,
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

  update product_variants v set reserved = v.reserved + oi.quantity
    from order_items oi where oi.order_id = v_order.id and oi.variant_id = v.id;

  insert into inventory_movements (variant_id, quantity, reason, order_id, actor, note)
    select variant_id, 0, 'reserve', v_order.id, v_user, 'reserva de ' || quantity || ' un.'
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

-- ------------------------------------------------------------------
-- Permissões das funções. No Supabase, funções novas nascem executáveis por anon e authenticated.
-- ------------------------------------------------------------------
revoke execute on function checkout_calc(uuid, delivery_method, text, text, text, payment_method) from public, anon, authenticated;

revoke execute on function checkout_quote(delivery_method, payment_method, text, text, text) from public, anon;
grant  execute on function checkout_quote(delivery_method, payment_method, text, text, text) to authenticated;

revoke execute on function create_order(delivery_method, payment_method, text, text) from public, anon;
grant  execute on function create_order(delivery_method, payment_method, text, text) to authenticated;

-- só o servidor (service role: webhook do Mercado Pago e painel) confirma ou devolve pedido
revoke execute on function mark_order_paid(uuid) from public, anon, authenticated;
revoke execute on function release_order_stock(uuid, order_status) from public, anon, authenticated;
revoke execute on function expire_stale_orders() from public, anon, authenticated;
