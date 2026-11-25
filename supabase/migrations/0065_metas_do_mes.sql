-- 0065: METAS DO MÊS POR LOJA (painel de gestão, 25/11/2026).
-- Meta mensal (recorrente) de cada loja: Mobilidade (vendas pagas no mês) e Energia solar (valor fechado no mês).
-- O painel mostra vendido, % da meta, ritmo por dia e previsão de fechamento. Metas são internas: só a equipe lê
-- (e só das lojas dela); escrita só pelo servidor (tela Metas do mês, quem tem Lojas → editar).
create table if not exists store_goals (
  store_id uuid primary key references stores(id) on delete cascade,
  mobilidade_cents int check (mobilidade_cents is null or mobilidade_cents between 0 and 2000000000),
  solar_cents int check (solar_cents is null or solar_cents between 0 and 2000000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
comment on table store_goals is 'Meta mensal de cada loja (centavos): mobilidade = vendas pagas; solar = valor fechado.';
alter table store_goals enable row level security;
drop policy if exists store_goals_read on store_goals;
create policy store_goals_read on store_goals for select
  using ((has_permission('orders', 'read') or has_permission('solar', 'read') or has_permission('stores', 'read')) and can_store(store_id));
revoke all on store_goals from anon;
grant select on store_goals to authenticated;
grant select, insert, update, delete on store_goals to service_role;
