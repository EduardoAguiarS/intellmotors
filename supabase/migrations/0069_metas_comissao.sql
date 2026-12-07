-- 0069: METAS POR PESSOA, SALÁRIO E COMISSÃO (decisões de 05/12/2026, ROADMAP P0 item 5).
--
-- Uma linha por pessoa da equipe: salário fixo, % de comissão de Mobilidade e de Solar (em pontos-base: 2,5% = 250),
-- mínimo do mês para liberar a comissão (nenhum, número de vendas ou valor vendido) e meta pessoal por área.
-- Vendas contam pelo vendedor (orders.seller_id, pedidos pagos, sem o frete) e pelo responsável do orçamento solar
-- (solar_quotes.handled_by, Fechado, valor fechado). O cálculo fica no painel (lib/commission.ts, com teste).
-- Sigilo: cada pessoa lê só a própria linha; quem tem staff:team ("ver metas, vendas, salário e comissão da equipe")
-- lê todas. Gravação só pelo servidor, depois de conferir staff:team + editar Equipe.

create table if not exists staff_compensation (
  user_id uuid primary key references auth.users(id) on delete cascade,
  salary_cents int check (salary_cents is null or salary_cents >= 0),
  commission_mob_bp int not null default 0 check (commission_mob_bp between 0 and 10000),
  commission_sol_bp int not null default 0 check (commission_sol_bp between 0 and 10000),
  min_kind text not null default 'none' check (min_kind in ('none', 'count', 'value')),
  min_value int not null default 0 check (min_value >= 0),
  goal_mob_cents int check (goal_mob_cents is null or goal_mob_cents >= 0),
  goal_sol_cents int check (goal_sol_cents is null or goal_sol_cents >= 0),
  updated_at timestamptz not null default now()
);
comment on table staff_compensation is 'Salário, comissão (pontos-base), mínimo do mês e meta pessoal de cada pessoa da equipe.';

alter table staff_compensation enable row level security;
drop policy if exists staff_compensation_read on staff_compensation;
create policy staff_compensation_read on staff_compensation for select
  using (user_id = auth.uid() or has_permission('staff', 'team'));
revoke all on staff_compensation from anon;
grant select on staff_compensation to authenticated;
grant select, insert, update, delete on staff_compensation to service_role;
