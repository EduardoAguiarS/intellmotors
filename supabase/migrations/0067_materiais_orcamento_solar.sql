-- 0067: MATERIAIS DO ORÇAMENTO SOLAR (pedido de 07/12/2026; ROADMAP de 05/12, P0 item 6).
--
-- - Além do kit (solar_quotes.product_id), o orçamento tem peças e materiais avulsos já cadastrados (qualquer
--   produto ativo que não seja kit: peça fora do site, placa, inversor, cabo…), com quantidade e preço unitário.
-- - A soma (preço do kit + materiais) é o valor sugerido do orçamento, sem mão de obra (calculado no painel).
-- - Fechado reserva kit + materiais juntos (por variação). Orçamento SEM kit também reserva.
-- - solar_quote_refresh_parts: refaz a reserva com o estoque de agora ("Verificar estoque e reservar", e depois de
--   mudar os materiais de um pedido Fechado). Não mexe se a instalação já deu baixa.
-- - Gravação só pelo servidor (chave de serviço); leitura para quem vê Energia solar e enxerga o pedido (loja e sigilo).

create table if not exists solar_quote_items (
  quote_id uuid not null references solar_quotes(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete restrict,
  quantity int not null check (quantity between 1 and 100000),
  unit_price_cents int not null check (unit_price_cents >= 0),
  created_at timestamptz not null default now(),
  primary key (quote_id, variant_id)
);
comment on table solar_quote_items is 'Peças e materiais avulsos do orçamento solar (além do kit): quantidade e preço unitário.';

alter table solar_quote_items enable row level security;
drop policy if exists solar_quote_items_read on solar_quote_items;
create policy solar_quote_items_read on solar_quote_items for select
  using (has_permission('solar', 'read') and exists (select 1 from solar_quotes q where q.id = quote_id));
revoke all on solar_quote_items from anon;
grant select on solar_quote_items to authenticated;
grant select, insert, update, delete on solar_quote_items to service_role;

-- reserva: kit + materiais, somados por variação (antes: só o kit)
create or replace function solar_quote_reserve_parts(p_quote uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  q solar_quotes;
  r record;
  v_avail int;
  v_take int;
begin
  select * into q from solar_quotes where id = p_quote;
  if q.id is null then return; end if;
  if exists (select 1 from solar_quote_parts where quote_id = p_quote and status in ('reservado', 'baixado')) then return; end if;
  delete from solar_quote_parts where quote_id = p_quote and status = 'liberado';

  for r in
    select x.variant_id, sum(x.needed)::int as needed
      from (
        select (select v.id from product_variants v where v.product_id = k.part_id order by v.active desc nulls last, v.id limit 1) as variant_id,
               ceil(k.quantity)::int as needed
          from kit_items k
         where q.product_id is not null and k.kit_id = q.product_id
        union all
        select i.variant_id, i.quantity from solar_quote_items i where i.quote_id = q.id
      ) x
     where x.variant_id is not null and x.needed > 0
     group by x.variant_id
  loop
    select greatest(s.stock - s.reserved, 0) into v_avail
      from store_stock s where s.store_id = q.store_id and s.variant_id = r.variant_id
       for update;
    v_take := least(coalesce(v_avail, 0), r.needed);
    if v_take > 0 then
      update store_stock set reserved = reserved + v_take, updated_at = now()
       where store_id = q.store_id and variant_id = r.variant_id;
      insert into inventory_movements (variant_id, quantity, reason, note, store_id, solar_quote_id)
      values (r.variant_id, 0, 'reserve', 'Reserva de material · pedido solar ' || coalesce(q.code, ''), q.store_id, q.id);
    end if;
    insert into solar_quote_parts (quote_id, variant_id, store_id, needed, reserved)
    values (q.id, r.variant_id, q.store_id, r.needed, v_take);
  end loop;
end $$;

create or replace function solar_quote_refresh_parts(p_quote uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  q solar_quotes;
begin
  select * into q from solar_quotes where id = p_quote for update;
  if q.id is null then return 'not_found'; end if;
  if q.status <> 'won' then return 'not_won'; end if;
  if exists (select 1 from solar_quote_parts where quote_id = p_quote and status = 'baixado') then return 'installed'; end if;
  perform solar_quote_release_parts(p_quote);
  perform solar_quote_reserve_parts(p_quote);
  return 'ok';
end $$;

revoke execute on function solar_quote_reserve_parts(uuid) from public, anon, authenticated;
revoke execute on function solar_quote_refresh_parts(uuid) from public, anon, authenticated;
