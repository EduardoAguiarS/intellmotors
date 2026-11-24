-- 0059: CUSTO DE COMPRA E CUSTO MÉDIO POR LOJA (ROADMAP C1, decidido em 24/11/2026).
--
-- A entrada de estoque passa a guardar quanto custou cada unidade (valor pago + frete + impostos e outras despesas,
-- rateados pela quantidade). Com isso o banco mantém o CUSTO MÉDIO PONDERADO de cada item em cada loja (padrão aceito
-- pelo fisco):
--   novo custo médio = (saldo × custo médio atual + quantidade que entrou × custo da entrada) ÷ (saldo + quantidade)
--
-- Regras:
--   - Entrada COM custo recalcula o custo médio da loja. Entrada sem custo, ajuste para cima e devolução não mudam.
--   - Saída (venda, venda manual, ajuste para baixo, transferência) grava na movimentação o custo médio do momento:
--     é o custo da mercadoria vendida, usado no lucro e na margem dos relatórios.
--   - Transferência leva o custo junto: a entrada no destino usa o custo médio da origem.
--   - Estoque antigo, que entrou sem custo, passa a valer pelo custo da primeira entrada com custo.
--
-- Privacidade: store_stock é de leitura pública (o site mostra "em estoque"), então o custo NÃO fica lá. Vai em
-- store_stock_cost, que só a equipe com a área "Custo e margem" (módulo costs) lê, e só das lojas dela.
-- Escrita só pelo gatilho do banco. Na tela, o custo das movimentações também só aparece para quem tem essa área.

alter table inventory_movements
  add column if not exists unit_cost_cents int check (unit_cost_cents is null or unit_cost_cents >= 0);
comment on column inventory_movements.unit_cost_cents is
  'Custo por unidade. Entrada: o custo informado (pago + frete + impostos, por unidade). Saída: o custo médio da loja no momento.';

create table if not exists store_stock_cost (
  store_id uuid not null references stores(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete cascade,
  avg_cost_cents int not null check (avg_cost_cents >= 0),
  updated_at timestamptz not null default now(),
  primary key (store_id, variant_id)
);
comment on table store_stock_cost is 'Custo médio ponderado de cada item em cada loja (centavos). Mantido pelo gatilho inventory_cost.';
create index if not exists store_stock_cost_variant_idx on store_stock_cost (variant_id);

alter table store_stock_cost enable row level security;
drop policy if exists store_stock_cost_read on store_stock_cost;
create policy store_stock_cost_read on store_stock_cost for select using (has_permission('costs', 'read'));
drop policy if exists store_stock_cost_store_scope on store_stock_cost;
create policy store_stock_cost_store_scope on store_stock_cost as restrictive for select using (can_store(store_id));
revoke all on store_stock_cost from anon;
grant select on store_stock_cost to authenticated;
grant select, insert, update, delete on store_stock_cost to service_role;

-- antes de gravar a movimentação: recalcula o custo médio (entrada com custo) ou carimba o custo da saída
create or replace function inventory_movement_cost() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_stock int;
  v_avg int;
begin
  if new.store_id is null or new.quantity = 0 then return new; end if; -- reserva/devolução de reserva: nada a fazer

  select avg_cost_cents into v_avg from store_stock_cost
   where store_id = new.store_id and variant_id = new.variant_id
   for update;

  if new.quantity > 0 and new.unit_cost_cents is not null then
    select stock into v_stock from store_stock where store_id = new.store_id and variant_id = new.variant_id;
    v_stock := greatest(coalesce(v_stock, 0), 0);
    insert into store_stock_cost (store_id, variant_id, avg_cost_cents)
    values (
      new.store_id, new.variant_id,
      case when v_avg is null or v_stock = 0 then new.unit_cost_cents
           else round((v_stock::numeric * v_avg + new.quantity::numeric * new.unit_cost_cents) / (v_stock + new.quantity))::int
      end
    )
    on conflict (store_id, variant_id) do update
      set avg_cost_cents = excluded.avg_cost_cents, updated_at = now();
  elsif new.quantity < 0 and new.unit_cost_cents is null then
    new.unit_cost_cents := v_avg; -- custo da mercadoria que saiu (null se o item ainda não tem custo)
  end if;
  return new;
end $$;

drop trigger if exists inventory_cost on inventory_movements;
create trigger inventory_cost before insert on inventory_movements
  for each row execute function inventory_movement_cost();

-- transferência (0045) agora leva o custo: a entrada no destino usa o custo médio da origem
create or replace function transfer_stock(
  p_actor uuid,
  p_variant uuid,
  p_from uuid,
  p_to uuid,
  p_qty int,
  p_note text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := gen_random_uuid();
  v_from stores;
  v_to stores;
  v_avail int;
  v_cost int;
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

  perform 1 from store_stock
   where variant_id = p_variant and store_id in (p_from, p_to)
   order by store_id
     for update;

  select stock - reserved into v_avail from store_stock where store_id = p_from and variant_id = p_variant;
  if coalesce(v_avail, 0) < p_qty then raise exception 'insufficient_stock:%', p_variant; end if;

  select avg_cost_cents into v_cost from store_stock_cost where store_id = p_from and variant_id = p_variant;

  insert into inventory_movements (variant_id, quantity, reason, actor, note, store_id, transfer_id, unit_cost_cents) values
    (p_variant, -p_qty, 'transfer', p_actor, concat_ws(' · ', 'para ' || v_to.name, v_note), p_from, v_id, null),
    (p_variant,  p_qty, 'transfer', p_actor, concat_ws(' · ', 'de ' || v_from.name, v_note), p_to, v_id, v_cost);

  return v_id;
end $$;

revoke execute on function transfer_stock(uuid, uuid, uuid, uuid, int, text) from public, anon, authenticated;
grant execute on function transfer_stock(uuid, uuid, uuid, uuid, int, text) to service_role;
