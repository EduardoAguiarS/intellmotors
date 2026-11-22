-- 0046: dados base para o sistema funcionar num banco NOVO (achado no ensaio do banco do zero, 22/11/2026).
--
-- Até aqui, cargos e permissões vinham só do supabase/seed.sql, que o `supabase db push` NÃO roda.
-- Um banco de produção novo ficaria sem o cargo Superadmin, e não daria para criar o primeiro acesso ao painel.
--
-- Idempotente: cria só o que não existe. Num banco que já tem os cargos (desenvolvimento), não muda nada,
-- e não mexe em permissões de cargos que já tenham alguma (podem ter sido editadas pelo painel).
--
-- Categorias e áreas atendidas NÃO entram aqui: são dados do negócio, cadastrados pelo painel
-- (e, no futuro, pelo onboarding do primeiro uso — ROADMAP item E). O seed.sql continua servindo ao banco local.

insert into roles (name, is_superadmin)
select v.name, v.sup
  from (values ('Superadmin', true), ('Vendedor', false), ('Estoque', false)) as v(name, sup)
 where not exists (select 1 from roles r where r.name = v.name);

-- Vendedor: pedidos, liberações, clientes, cupons e chamados (leitura e escrita) — igual ao seed.sql
insert into role_permissions (role_id, module, action)
select r.id, m, a
  from roles r,
       unnest(array['orders','releases','customers','coupons','support']) m,
       unnest(array['read','write']) a
 where r.name = 'Vendedor'
   and not exists (select 1 from role_permissions p where p.role_id = r.id);

-- Estoque: produtos e estoque (leitura e escrita) — igual ao seed.sql
insert into role_permissions (role_id, module, action)
select r.id, m, a
  from roles r,
       unnest(array['products','inventory']) m,
       unnest(array['read','write']) a
 where r.name = 'Estoque'
   and not exists (select 1 from role_permissions p where p.role_id = r.id);
