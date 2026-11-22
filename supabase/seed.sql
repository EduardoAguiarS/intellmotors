-- seed.sql — dados de EXEMPLO para o banco local e para os testes da pipeline (GitHub Actions).
-- O `supabase db push` NÃO roda este arquivo: bancos de desenvolvimento e produção não recebem nada daqui.
--
-- Cargos e permissões (Superadmin, Vendedor, Estoque) NÃO ficam mais aqui: vêm da migration
-- 0046_base_data.sql, que roda em qualquer banco novo (achado no ensaio do banco do zero, 22/11/2026).

insert into categories (name, slug, sort_order) values
  ('Patinetes elétricos','patinetes-eletricos',1),
  ('Triciclos de drift','triciclos-drift',2),
  ('Motos elétricas','motos-eletricas',3),
  ('Bikes elétricas','bikes-eletricas',4),
  ('Acessórios','acessorios',5),
  ('Peças e manutenção','pecas-manutencao',6);

-- Áreas atendidas (valores do protótipo; confirmar com a loja)
insert into service_areas (name, cep_start, cep_end, delivery_fee_cents, active) values
  ('Pres. Venceslau — Centro',  '19400000', '19409999',    0, true),
  ('Pres. Venceslau — Bairros', '19410000', '19419999', 3000, true),
  ('Presidente Prudente',       '19000000', '19119999', 9000, true),
  ('Santo Anastácio',           '19360000', '19369999', 5000, false);

-- Promover o primeiro superadmin (rodar UMA vez, depois de o usuário existir):
-- insert into staff_users (user_id, role_id)
--   select u.id, r.id from auth.users u, roles r
--   where u.email = 'edu@intellmotors.com' and r.name = 'Superadmin';
