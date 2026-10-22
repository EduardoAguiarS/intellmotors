-- 0011_admin_ops.sql — operações do painel: cancelar pedido e liberar venda.
-- Chamadas só pelo servidor (service role) depois de checar a permissão do operador.

-- Cancelar pedido:
--   aguardando pagamento → devolve a RESERVA (estoque físico não tinha baixado)
--   pago / separação / pronto / em entrega → devolve ao ESTOQUE (movimentação +qtd)
-- Estorno no Mercado Pago, quando houver, é feito à parte (o painel avisa).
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
    insert into inventory_movements (variant_id, quantity, reason, order_id, actor, note)
      select variant_id, quantity, 'release', p_order, p_actor, 'devolução por cancelamento do pedido #' || v.number
      from order_items where order_id = p_order;
    return 'restocked';
  end if;
  return 'noop';
end $$;

-- Liberar venda fora da área: gera (ou renova) o link único com o frete combinado.
-- Validade vem de store_settings.release_link_hours.
create or replace function release_sale(p_request uuid, p_fee_cents int, p_note text, p_actor uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v sale_release_requests;
  v_hours int;
  v_token text;
begin
  select * into v from sale_release_requests where id = p_request for update;
  if v.id is null then raise exception 'request_not_found'; end if;
  if v.status not in ('pending', 'released', 'expired') then raise exception 'request_closed'; end if;
  if p_fee_cents is null or p_fee_cents < 0 then raise exception 'invalid_fee'; end if;

  select release_link_hours into v_hours from store_settings where id = 1;

  insert into sale_release_tokens (request_id, delivery_fee_cents, expires_at)
    values (p_request, p_fee_cents, now() + make_interval(hours => coalesce(v_hours, 48)))
  on conflict (request_id) do update set
    token = encode(extensions.gen_random_bytes(24), 'hex'),   -- link novo invalida o anterior
    delivery_fee_cents = excluded.delivery_fee_cents,
    expires_at = excluded.expires_at,
    used_at = null,
    created_at = now()
  returning token into v_token;

  update sale_release_requests
    set status = 'released',
        admin_note = coalesce(nullif(trim(p_note), ''), admin_note),
        decided_by = p_actor,
        decided_at = now()
  where id = p_request;

  return v_token;
end $$;

revoke execute on function cancel_order(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function release_sale(uuid, int, text, uuid) from public, anon, authenticated;
