-- 0045: MULTILOJA · fase 3 · transferência de estoque entre lojas (na hora). Desenho em docs/MULTILOJA.md.
--
-- "Transferir 2 un. do Kugoo de Presidente Venceslau para Bataguassu": uma SAÍDA na origem e uma ENTRADA no destino,
-- gravadas juntas (ou as duas acontecem, ou nenhuma). As duas pontas ficam ligadas por transfer_id.
--
-- Usa o mesmo caminho de toda movimentação (gatilho apply_inventory_movement, 0039), então continua tudo valendo:
--   - o saldo da origem nunca fica negativo nem abaixo do reservado (regra da tabela store_stock);
--   - o total da variação (soma das lojas) não muda;
--   - avise-me do destino dispara se o produto voltar lá; push de "Esgotou em …" dispara se a origem zerar (0044).
--
-- Só ADICIONA (um tipo de movimentação, uma coluna e uma função). Nada do que existe muda de comportamento.

alter type movement_reason add value if not exists 'transfer';

alter table inventory_movements add column if not exists transfer_id uuid;
create index if not exists inventory_movements_transfer_idx
  on inventory_movements (transfer_id) where transfer_id is not null;

create or replace function transfer_stock(
  p_actor uuid,
  p_variant uuid,
  p_from uuid,          -- loja de origem
  p_to uuid,            -- loja de destino (precisa estar ativa)
  p_qty int,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := gen_random_uuid();
  v_from stores;
  v_to stores;
  v_avail int;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if p_qty is null or p_qty < 1 then raise exception 'invalid_quantity'; end if;
  if p_from is null or p_to is null or p_from = p_to then raise exception 'same_store'; end if;

  select * into v_from from stores where id = p_from;
  select * into v_to from stores where id = p_to;
  if v_from.id is null or v_to.id is null then raise exception 'invalid_store'; end if;
  if not v_to.active then raise exception 'inactive_store'; end if;

  perform 1 from product_variants where id = p_variant;
  if not found then raise exception 'invalid_item'; end if;

  -- trava as linhas das duas lojas sempre na mesma ordem (duas transferências cruzadas não travam uma à outra)
  perform 1 from store_stock
   where variant_id = p_variant and store_id in (p_from, p_to)
   order by store_id
     for update;

  -- disponível na origem = físico - reservado (reservado é de pedido aguardando pagamento: não sai)
  select stock - reserved into v_avail from store_stock where store_id = p_from and variant_id = p_variant;
  if coalesce(v_avail, 0) < p_qty then raise exception 'insufficient_stock:%', p_variant; end if;

  -- saída primeiro, entrada depois (o gatilho aplica cada uma no estoque da sua loja)
  insert into inventory_movements (variant_id, quantity, reason, actor, note, store_id, transfer_id) values
    (p_variant, -p_qty, 'transfer', p_actor, concat_ws(' · ', 'para ' || v_to.name, v_note), p_from, v_id),
    (p_variant,  p_qty, 'transfer', p_actor, concat_ws(' · ', 'de ' || v_from.name, v_note), p_to, v_id);

  return v_id;
end $$;

-- só o servidor do painel chama (ele confere permissão de estoque e acesso às duas lojas antes)
revoke execute on function transfer_stock(uuid, uuid, uuid, uuid, int, text) from public, anon, authenticated;
grant execute on function transfer_stock(uuid, uuid, uuid, uuid, int, text) to service_role;
