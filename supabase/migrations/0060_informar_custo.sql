-- 0060: INFORMAR CUSTO do estoque que já está na prateleira (complemento da 0059).
--
-- Itens que entraram antes do custo existir ficam sem custo médio, e a única forma de dar custo era uma entrada nova
-- (que aumenta o saldo). set_stock_cost define o custo médio de um item numa loja SEM mexer no saldo.
--
-- Fica no histórico: uma movimentação de quantidade 0 ("Custo informado" ou "Custo corrigido") com quem fez e o
-- custo em unit_cost_cents (o valor só aparece na tela para quem tem a área "Custo e margem").
-- Quantidade 0 não passa pelos gatilhos de saldo (apply_inventory_movement) nem de custo (inventory_cost).
-- Custo igual ao atual não grava nada.

create or replace function set_stock_cost(
  p_actor uuid,
  p_store uuid,
  p_variant uuid,
  p_cost int
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_old int;
begin
  if p_cost is null or p_cost < 0 then raise exception 'invalid_cost'; end if;
  perform 1 from stores where id = p_store;
  if not found then raise exception 'invalid_store'; end if;
  perform 1 from product_variants where id = p_variant;
  if not found then raise exception 'invalid_item'; end if;

  select avg_cost_cents into v_old from store_stock_cost
   where store_id = p_store and variant_id = p_variant
   for update;
  if v_old = p_cost then return; end if;

  insert into store_stock_cost (store_id, variant_id, avg_cost_cents)
  values (p_store, p_variant, p_cost)
  on conflict (store_id, variant_id) do update
    set avg_cost_cents = excluded.avg_cost_cents, updated_at = now();

  insert into inventory_movements (variant_id, quantity, reason, actor, note, store_id, unit_cost_cents)
  values (p_variant, 0, 'adjustment', p_actor,
          case when v_old is null then 'Custo informado' else 'Custo corrigido' end,
          p_store, p_cost);
end $$;

-- só o servidor do painel chama (ele confere a área "Custo e margem" e o acesso à loja antes)
revoke execute on function set_stock_cost(uuid, uuid, uuid, int) from public, anon, authenticated;
grant execute on function set_stock_cost(uuid, uuid, uuid, int) to service_role;
