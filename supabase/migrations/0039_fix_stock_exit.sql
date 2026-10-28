-- 0039: CORREÇÃO URGENTE do multiloja · etapa 2 (0031). Toda SAÍDA de estoque estava sendo recusada.
--
-- Achado no teste automatizado de 28/10 (ajuste de 7 para 5 numa variação sem reserva):
--   "new row for relation store_stock violates check constraint store_stock_check".
--
-- Por quê: a 0031 grava a movimentação com
--   insert into store_stock (..., stock) values (..., quantidade) on conflict do update set stock = stock + ...
-- Numa SAÍDA a quantidade é negativa (ex.: -2). O Postgres confere as regras da tabela (stock >= 0 e
-- reserved <= stock) na linha "que seria inserida" ANTES de perceber que ela já existe e trocar pelo update.
-- Resultado: -2 é recusado mesmo com 7 na prateleira.
--
-- Isso atingia toda saída: venda paga pelo site (mark_order_paid), venda manual, ajuste para baixo e
-- estoque devolvido negativo. Entradas e reservas funcionavam.
--
-- Correção: atualiza a linha da loja primeiro; só cria a linha quando ela ainda não existe, e só para entrada.
-- Saída numa loja que nunca teve aquela variação = sem estoque (erro claro, nada é gravado).
-- As regras da tabela continuam valendo no update: o saldo nunca fica negativo nem abaixo do reservado.

create or replace function apply_inventory_movement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.quantity = 0 then return new; end if; -- reserva/devolução de reserva: o físico não muda

  update store_stock
     set stock = stock + new.quantity, updated_at = now()
   where store_id = new.store_id and variant_id = new.variant_id;

  if not found then
    if new.quantity < 0 then
      raise exception 'insufficient_stock:%', new.variant_id;
    end if;
    -- primeira entrada desta variação nesta loja (o on conflict cobre duas entradas ao mesmo tempo)
    insert into store_stock (store_id, variant_id, stock)
    values (new.store_id, new.variant_id, new.quantity)
    on conflict (store_id, variant_id) do update
      set stock = store_stock.stock + excluded.stock, updated_at = now();
  end if;

  return new;
end $$;
-- o gatilho inventory_apply (0005) continua o mesmo, agora chamando esta versão
