-- 0031: MULTILOJA · etapa 2 (estoque por loja). Desenho em docs/MULTILOJA.md.
--
-- O estoque de verdade passa a ficar em store_stock (uma linha por loja × variação).
-- product_variants.stock / reserved continuam existindo, mas viram o TOTAL de todas as lojas, recalculado
-- sozinho a cada mudança. Assim o site, o painel, o avise-me e os avisos de estoque (que leem esses números)
-- continuam funcionando sem mudança, e com uma loja só o total é exatamente o estoque dela.
--
-- O que muda por dentro (sem mudar o que o cliente ou a equipe veem):
--   - movimentação de estoque (entrada, ajuste, venda…) mexe no estoque da LOJA da movimentação;
--   - reserva (criar pedido), baixa (pago), devolução (expirou/cancelou) e venda manual mexem no estoque
--     da LOJA DO PEDIDO;
--   - ninguém consegue gravar o total direto (trava): ele só muda pelas lojas.
--
-- Conferência no fim: o total de cada variação tem que bater com a soma das lojas. Se não bater, a migration
-- inteira é desfeita.

-- ------------------------------------------------------------------
-- Estoque por loja
-- ------------------------------------------------------------------
create table if not exists store_stock (
  store_id uuid not null references stores(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  stock int not null default 0 check (stock >= 0),          -- físico na loja
  reserved int not null default 0 check (reserved >= 0),    -- separado para pedidos aguardando pagamento
  min_stock int check (min_stock is null or min_stock >= 0), -- vazio = usa o mínimo da variação
  updated_at timestamptz not null default now(),
  primary key (store_id, variant_id),
  check (reserved <= stock)
);
create index if not exists store_stock_variant_idx on store_stock (variant_id);

alter table store_stock enable row level security;
drop policy if exists store_stock_read on store_stock;
-- disponibilidade por loja é informação pública (a loja já mostra "em estoque"); escrita só pelas funções do banco
create policy store_stock_read on store_stock for select using (true);
grant select on store_stock to anon, authenticated;
grant select, insert, update, delete on store_stock to service_role;

-- o estoque de hoje vira o estoque da Loja 1
insert into store_stock (store_id, variant_id, stock, reserved)
select default_store_id(), v.id, v.stock, v.reserved from product_variants v
on conflict (store_id, variant_id) do nothing;

-- ------------------------------------------------------------------
-- Total da variação = soma das lojas (recalculado sozinho)
-- ------------------------------------------------------------------
create or replace function sync_variant_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id uuid := coalesce(new.variant_id, old.variant_id);
begin
  perform set_config('app.stock_sync', 'on', true);
  update product_variants pv set
    stock    = coalesce((select sum(s.stock)    from store_stock s where s.variant_id = v_id), 0),
    reserved = coalesce((select sum(s.reserved) from store_stock s where s.variant_id = v_id), 0)
  where pv.id = v_id;
  perform set_config('app.stock_sync', 'off', true);
  return null;
end $$;

drop trigger if exists store_stock_sync on store_stock;
create trigger store_stock_sync after insert or update or delete on store_stock
  for each row execute function sync_variant_totals();

-- Trava: o total só muda pelas lojas (evita alguém gravar o número direto e ele divergir)
create or replace function guard_variant_stock() returns trigger language plpgsql as $$
begin
  if (new.stock is distinct from old.stock or new.reserved is distinct from old.reserved)
     and coalesce(current_setting('app.stock_sync', true), 'off') <> 'on' then
    raise exception 'O estoque agora é por loja: use uma movimentação de estoque (entrada ou ajuste) em vez de alterar o total.';
  end if;
  return new;
end $$;

drop trigger if exists product_variants_stock_guard on product_variants;
create trigger product_variants_stock_guard before update of stock, reserved on product_variants
  for each row execute function guard_variant_stock();

-- Variação criada já com estoque (ex.: importação): o número vai para a loja principal
create or replace function variant_initial_store_stock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.stock, 0) > 0 or coalesce(new.reserved, 0) > 0 then
    insert into store_stock (store_id, variant_id, stock, reserved)
    values (default_store_id(), new.id, new.stock, new.reserved)
    on conflict (store_id, variant_id) do nothing;
  end if;
  return null;
end $$;

drop trigger if exists product_variants_initial_store_stock on product_variants;
create trigger product_variants_initial_store_stock after insert on product_variants
  for each row execute function variant_initial_store_stock();

-- ------------------------------------------------------------------
-- Movimentação de estoque → estoque da loja da movimentação
-- (entrada e ajuste no painel, estoque inicial no cadastro, venda, venda manual, devolução de pedido pago)
-- ------------------------------------------------------------------
create or replace function apply_inventory_movement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.quantity = 0 then return new; end if; -- reserva/devolução de reserva: o físico não muda
  insert into store_stock (store_id, variant_id, stock)
  values (new.store_id, new.variant_id, new.quantity)  -- loja ainda sem linha + saída = erro de estoque (correto)
  on conflict (store_id, variant_id) do update
    set stock = store_stock.stock + excluded.stock, updated_at = now();
  return new;
end $$;
-- o gatilho inventory_apply (0005) continua o mesmo, agora chamando esta versão

-- ------------------------------------------------------------------
-- Pedido pago: a reserva da loja do pedido vira baixa definitiva
-- ------------------------------------------------------------------
create or replace function mark_order_paid(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_store uuid;
begin
  update orders set status = 'paid', paid_at = now(), reserved_until = null
  where id = p_order and status = 'awaiting_payment'
  returning store_id into v_store;
  if not found then return; end if; -- idempotente

  update store_stock s set reserved = s.reserved - oi.quantity, updated_at = now()
  from order_items oi
  where oi.order_id = p_order and s.variant_id = oi.variant_id and s.store_id = v_store;

  insert into inventory_movements (variant_id, quantity, reason, order_id, store_id)
  select variant_id, -quantity, 'sale', p_order, v_store from order_items where order_id = p_order;
end $$;

-- ------------------------------------------------------------------
-- Devolver a reserva (expirou, recusado, cancelado antes de pagar)
-- ------------------------------------------------------------------
create or replace function release_order_stock(p_order uuid, p_status order_status) returns void
language plpgsql security definer set search_path = public as $$
declare v_store uuid;
begin
  update orders set status = p_status, reserved_until = null
  where id = p_order and status = 'awaiting_payment'
  returning store_id into v_store;
  if not found then return; end if;

  update store_stock s set reserved = s.reserved - oi.quantity, updated_at = now()
  from order_items oi
  where oi.order_id = p_order and s.variant_id = oi.variant_id and s.store_id = v_store;

  insert into inventory_movements (variant_id, quantity, reason, order_id, store_id)
  select variant_id, 0, 'release', p_order, v_store from order_items where order_id = p_order;
end $$;

-- ------------------------------------------------------------------
-- Cancelar pedido: pago → os itens voltam ao estoque DA LOJA DO PEDIDO
-- (igual à 0011, com a loja nas movimentações)
-- ------------------------------------------------------------------
create or replace function cancel_order(p_order uuid, p_actor uuid, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v orders;
  v_note text := 'Cancelado' || coalesce(': ' || nullif(trim(p_reason), ''), '');
begin
  select * into v from orders where id = p_order for update;
  if v.id is null then return 'not_found'; end if;

  if v.status = 'awaiting_payment' then
    perform release_order_stock(p_order, 'cancelled');
    update orders set note = concat_ws(E'\n', note, v_note) where id = p_order;
    update payments set status = 'cancelled' where order_id = p_order and status = 'pending';
    return 'released';
  elsif v.status in ('paid', 'preparing', 'ready_for_pickup', 'out_for_delivery') then
    update orders set status = 'cancelled', note = concat_ws(E'\n', note, v_note) where id = p_order;
    insert into inventory_movements (variant_id, quantity, reason, order_id, actor, note, store_id)
      select variant_id, quantity, 'release', p_order, p_actor, 'devolução por cancelamento do pedido #' || v.number, v.store_id
      from order_items where order_id = p_order;
    return 'restocked';
  end if;
  return 'noop';
end $$;
revoke execute on function cancel_order(uuid, uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- Criar pedido (checkout): reserva no estoque da LOJA DO CARRINHO
-- (igual à 0009, com a loja; o cálculo de preço/cupom/frete continua em checkout_calc)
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

  -- loja do pedido = loja do carrinho (até o site escolher loja, é sempre a principal)
  select coalesce(c.store_id, default_store_id()) into v_store from carts c where c.user_id = v_user;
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
    -- aponta um item que faltou (a loja não tem a linha ou não tem saldo); tudo é desfeito pela exceção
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

-- ------------------------------------------------------------------
-- Venda manual (balcão / WhatsApp): baixa o estoque da loja informada (vazio = principal)
-- (igual à 0012, com a loja; novo parâmetro opcional p_store no fim)
-- ------------------------------------------------------------------
drop function if exists create_manual_order(uuid, jsonb, jsonb, delivery_method, jsonb, int, text, text);

create or replace function create_manual_order(
  p_actor uuid,
  p_customer jsonb,          -- {name, whatsapp, cpf?, email?}
  p_items jsonb,             -- [{variant_id, quantity, unit_price_cents}]
  p_delivery delivery_method,
  p_address jsonb,           -- endereço quando delivery; null na retirada
  p_fee_cents int,
  p_payment_note text,
  p_note text,
  p_store uuid default null  -- loja da venda (vazio = loja principal)
) returns orders language plpgsql security definer set search_path = public as $$
declare
  v_order orders;
  v_sub int := 0;
  v_store uuid := coalesce(p_store, default_store_id());
  r record;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then raise exception 'no_items'; end if;
  if coalesce(p_fee_cents, 0) < 0 then raise exception 'invalid_fee'; end if;
  if not exists (select 1 from stores where id = v_store and active) then raise exception 'invalid_store'; end if;

  -- trava e confere o estoque DA LOJA somando linhas repetidas da mesma variação
  for r in
    select (i->>'variant_id')::uuid as variant_id, sum((i->>'quantity')::int) as qty
    from jsonb_array_elements(p_items) i group by 1
  loop
    if r.qty is null or r.qty <= 0 then raise exception 'invalid_item'; end if;
    perform 1 from product_variants where id = r.variant_id;
    if not found then raise exception 'invalid_item'; end if;
    perform 1 from store_stock where store_id = v_store and variant_id = r.variant_id for update;
    if coalesce((select stock - reserved from store_stock where store_id = v_store and variant_id = r.variant_id), 0) < r.qty then
      raise exception 'insufficient_stock:%', r.variant_id;
    end if;
  end loop;

  select coalesce(sum((i->>'quantity')::int * (i->>'unit_price_cents')::int), 0) into v_sub
  from jsonb_array_elements(p_items) i;
  if exists (select 1 from jsonb_array_elements(p_items) i where (i->>'unit_price_cents')::int < 0) then
    raise exception 'invalid_item';
  end if;

  insert into orders (user_id, store_id, channel, status, delivery, address, customer, subtotal_cents, discount_cents,
                      delivery_fee_cents, total_cents, payment_method, paid_at, note)
  values (null, v_store, 'manual', 'paid', p_delivery,
          case when p_delivery = 'pickup' then '{"pickup": true}'::jsonb else coalesce(p_address, '{}'::jsonb) end,
          p_customer, v_sub, 0, coalesce(p_fee_cents, 0), v_sub + coalesce(p_fee_cents, 0),
          'seller_direct', now(),
          nullif(concat_ws(E'\n', nullif(trim(p_payment_note), ''), nullif(trim(p_note), '')), ''))
  returning * into v_order;

  insert into order_items (order_id, variant_id, product_name, variant_name, unit_price_cents, quantity)
  select v_order.id, v.id, p.name, v.name, (i->>'unit_price_cents')::int, (i->>'quantity')::int
  from jsonb_array_elements(p_items) i
  join product_variants v on v.id = (i->>'variant_id')::uuid
  join products p on p.id = v.product_id;

  insert into inventory_movements (variant_id, quantity, reason, order_id, actor, note, store_id)
  select variant_id, -quantity, 'manual_sale', v_order.id, p_actor, 'venda manual #' || v_order.number, v_store
  from order_items where order_id = v_order.id;

  insert into payments (order_id, method, status, amount_cents, confirmed_by, provider_data)
  values (v_order.id, 'seller_direct', 'approved', v_order.total_cents, p_actor,
          jsonb_build_object('manual', true, 'note', nullif(trim(p_payment_note), '')));

  return v_order;
end $$;

revoke execute on function create_manual_order(uuid, jsonb, jsonb, delivery_method, jsonb, int, text, text, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- Conferência: total de cada variação = soma das lojas (se falhar, nada é aplicado)
-- ------------------------------------------------------------------
do $$
declare v_bad int;
begin
  select count(*) into v_bad
  from product_variants v
  left join (select variant_id, sum(stock) as st, sum(reserved) as rs from store_stock group by variant_id) s
    on s.variant_id = v.id
  where v.stock <> coalesce(s.st, 0) or v.reserved <> coalesce(s.rs, 0);
  if v_bad > 0 then
    raise exception 'multiloja: % variação(ões) com total diferente da soma das lojas', v_bad;
  end if;
end $$;
