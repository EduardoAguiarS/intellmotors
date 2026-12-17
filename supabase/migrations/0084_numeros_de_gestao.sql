-- 0084: números de gestão que faltavam nos Relatórios (item 7 do plano de 17/12).
--
-- 1) Hora do primeiro atendimento do orçamento solar.
-- Por quê: o relatório solar precisa do "tempo até o primeiro atendimento" (quanto o cliente que pediu orçamento pelo
-- site esperou até a equipe mexer no pedido). Não havia onde medir: solar_quotes não guarda histórico de status.
-- Agora: first_response_at = a primeira vez que o pedido sai de "Novo" (em análise, enviado, fechado ou perdido).
-- Gravado por gatilho, uma vez só. Pedidos antigos ficam sem a hora (o relatório conta a partir de agora).

alter table solar_quotes add column if not exists first_response_at timestamptz;

comment on column solar_quotes.first_response_at is
  'Primeira vez que o pedido saiu de "Novo" (gatilho solar_first_response). Base do tempo até o primeiro atendimento.';

create or replace function solar_first_response() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.first_response_at is null and old.status = 'new' and new.status <> 'new' then
    new.first_response_at := now();
  end if;
  return new;
end $$;

drop trigger if exists solar_first_response on solar_quotes;
create trigger solar_first_response before update of status on solar_quotes
  for each row execute function solar_first_response();

-- 2) Estoque parado: saldo por variação e loja com a primeira entrada e a última venda (para "sem venda há N dias")
--    e o custo médio (valor parado). Feito no banco porque o histórico passa fácil das 1.000 linhas da API.
--    p_area: 'solar' = categorias solares; 'mobilidade' = as demais; null = todas.
create or replace function stock_age(p_stores uuid[], p_area text default null)
returns table (
  variant_id uuid, store_id uuid, available int, first_in_at timestamptz, last_sale_at timestamptz, avg_cost_cents int
) language sql stable security definer set search_path = public as $$
  select s.variant_id, s.store_id, (s.stock - s.reserved)::int,
         (select min(m.created_at) from inventory_movements m
           where m.variant_id = s.variant_id and m.store_id = s.store_id and m.quantity > 0),
         (select max(m.created_at) from inventory_movements m
           where m.variant_id = s.variant_id and m.store_id = s.store_id and m.reason in ('sale', 'manual_sale')),
         c.avg_cost_cents
    from store_stock s
    join product_variants v on v.id = s.variant_id
    join products p on p.id = v.product_id
    left join categories cat on cat.id = p.category_id
    left join store_stock_cost c on c.variant_id = s.variant_id and c.store_id = s.store_id
   where s.stock - s.reserved > 0
     and (p_stores is null or s.store_id = any (p_stores))
     and (p_area is null or (case when cat.area = 'solar' then 'solar' else 'mobilidade' end) = p_area)
$$;
revoke execute on function stock_age(uuid[], text) from public, anon, authenticated;
grant execute on function stock_age(uuid[], text) to service_role;

-- 3) Movimentações do período, somadas por tipo (entrada, venda, ajuste…), para o relatório de estoque.
create or replace function movement_summary(p_stores uuid[], p_from timestamptz, p_to timestamptz, p_area text default null)
returns table (reason text, moves bigint, units_in bigint, units_out bigint, cost_in_cents bigint)
language sql stable security definer set search_path = public as $$
  select m.reason::text, count(*),
         coalesce(sum(m.quantity) filter (where m.quantity > 0), 0),
         coalesce(-sum(m.quantity) filter (where m.quantity < 0), 0),
         coalesce(sum(m.quantity::bigint * m.unit_cost_cents) filter (where m.quantity > 0 and m.unit_cost_cents is not null), 0)
    from inventory_movements m
    join product_variants v on v.id = m.variant_id
    join products p on p.id = v.product_id
    left join categories cat on cat.id = p.category_id
   where m.created_at >= p_from and m.created_at <= p_to
     and m.quantity <> 0
     and (p_stores is null or m.store_id = any (p_stores))
     and (p_area is null or (case when cat.area = 'solar' then 'solar' else 'mobilidade' end) = p_area)
   group by m.reason
$$;
revoke execute on function movement_summary(uuid[], timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function movement_summary(uuid[], timestamptz, timestamptz, text) to service_role;
