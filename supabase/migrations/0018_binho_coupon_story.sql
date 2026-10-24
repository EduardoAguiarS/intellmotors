-- 0018: cupom "Escolha do Binho" e link do Instagram na janela de abertura.

-- ------------------------------------------------------------------
-- 1) Cupom com escopo "binho": vale para todos os produtos com o selo
--    (inclusive os marcados depois que o cupom foi criado).
--    As comparações usam scope::text para funcionar na mesma execução
--    em que o valor novo é adicionado ao tipo.
-- ------------------------------------------------------------------
alter type coupon_scope add value if not exists 'binho';

alter table coupons drop constraint if exists coupons_scope_chk;
alter table coupons add constraint coupons_scope_chk check (
  (scope::text = 'all'      and category_id is null     and product_id is null     and variant_id is null) or
  (scope::text = 'category' and category_id is not null and product_id is null     and variant_id is null) or
  (scope::text = 'product'  and product_id is not null  and category_id is null) or
  (scope::text = 'binho'    and category_id is null     and product_id is null     and variant_id is null));

-- checkout_calc: igual à 0013, com a elegibilidade "binho" (produto marcado com o selo)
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
  select id into v_cart from carts where user_id = p_user;

  if nullif(trim(p_coupon_code), '') is not null then
    select * into v_coupon from coupons
      where code = upper(trim(p_coupon_code)) and active
        and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now());
    if v_coupon.id is null then
      v_coupon_error := 'coupon_invalid';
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
           v.stock, v.reserved, coalesce(v.active, true) as vactive,
           p.id as pid, p.category_id, p.name as pname, coalesce(p.active, true) as pactive,
           p.pix_discount_pct, p.max_installments, p.interest_free_installments,
           p.free_shipping, p.shipping_extra_cents, coalesce(p.binho_pick, false) as binho_pick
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
        v_cep_status := 'released';
      end if;
    elsif length(v_cep) <> 8 then
      v_errors := array_append(v_errors, 'cep_invalid'); v_cep_status := 'invalid';
    else
      v_area := find_service_area(v_cep);
      if v_area.id is null then
        v_errors := array_append(v_errors, 'cep_not_served'); v_cep_status := 'not_served';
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
    'reserve_minutes', case when p_payment = 'seller_direct' then s.seller_direct_hours * 60 else s.reserve_minutes end
  );
end $$;

revoke execute on function checkout_calc(uuid, delivery_method, text, text, text, payment_method) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- 2) Janela de abertura: link do post no Instagram (abre em nova guia)
-- ------------------------------------------------------------------
alter table home_popup add column if not exists instagram_url text;
