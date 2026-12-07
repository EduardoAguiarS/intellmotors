-- 0068: MATERIAL QUE CHEGA RESERVA SOZINHO (pedido de 07/12/2026: "se eu repor o estoque essa quantidade não atualiza").
--
-- Toda entrada positiva no estoque (entrada, ajuste para cima, transferência recebida) completa a reserva dos pedidos
-- solares Fechados que esperavam aquela peça na mesma loja, do mais antigo (fechado antes) para o mais novo, sem passar
-- do que cada pedido precisa nem do saldo disponível. O gatilho roda depois de inventory_apply (ordem alfabética).
-- O painel mostra "pedidos aguardando material · comprar Y" (Solar, Orçamentos e Estoque de peças).

create or replace function solar_parts_top_up(p_store uuid, p_variant uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_avail int;
  v_take int;
begin
  for r in
    select sp.quote_id, sp.needed - sp.reserved as falta, q.code
      from solar_quote_parts sp
      join solar_quotes q on q.id = sp.quote_id
     where sp.store_id = p_store and sp.variant_id = p_variant
       and sp.status = 'reservado' and sp.reserved < sp.needed and q.status = 'won'
     order by q.closed_at nulls last, q.created_at
       for update of sp
  loop
    select greatest(s.stock - s.reserved, 0) into v_avail
      from store_stock s where s.store_id = p_store and s.variant_id = p_variant
       for update;
    exit when coalesce(v_avail, 0) <= 0;
    v_take := least(v_avail, r.falta);
    update store_stock set reserved = reserved + v_take, updated_at = now()
     where store_id = p_store and variant_id = p_variant;
    update solar_quote_parts set reserved = reserved + v_take
     where quote_id = r.quote_id and variant_id = p_variant;
    insert into inventory_movements (variant_id, quantity, reason, note, store_id, solar_quote_id)
    values (p_variant, 0, 'reserve', 'Reserva ao chegar material · pedido solar ' || coalesce(r.code, ''), p_store, r.quote_id);
  end loop;
end $$;
revoke execute on function solar_parts_top_up(uuid, uuid) from public, anon, authenticated;

create or replace function inventory_solar_top_up() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.quantity > 0 and new.store_id is not null then
    perform solar_parts_top_up(new.store_id, new.variant_id);
  end if;
  return null;
end $$;

drop trigger if exists zzz_solar_top_up on inventory_movements;
create trigger zzz_solar_top_up after insert on inventory_movements
  for each row execute function inventory_solar_top_up();
