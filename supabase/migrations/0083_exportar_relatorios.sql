-- 0083: permissão especial "Exportar" nos cargos (ROADMAP C2, item 6 do plano de 17/12).
--
-- Por quê: até aqui, quem via um relatório também baixava a planilha e imprimia (e quem via Clientes baixava a lista
-- com CPF e contatos). A loja quer decidir quem pode tirar os dados do painel.
-- Nova ação em role_permissions: 'export', marcada por área no cargo (Equipe e cargos):
--   orders:export    → imprimir/PDF e planilha dos relatórios de vendas (Mobilidade e Geral)
--   solar:export     → imprimir/PDF e planilha dos relatórios de energia solar
--   customers:export → planilha de clientes
-- Para nada mudar de surpresa, os cargos que já veem essas áreas recebem 'export' agora; a loja desmarca onde quiser.
-- Superadmin tem tudo (is_superadmin), como sempre.

do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.role_permissions'::regclass and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%action%'
  loop
    execute format('alter table public.role_permissions drop constraint %I', c);
  end loop;
end $$;

alter table role_permissions add constraint role_permissions_action_check
  check (action in ('read', 'write', 'team', 'change_seller', 'assign_seller', 'export'));

insert into role_permissions (role_id, module, action)
select distinct rp.role_id, rp.module, 'export'
  from role_permissions rp
  join roles r on r.id = rp.role_id
 where rp.module in ('orders', 'solar', 'customers') and rp.action = 'read'
   and not r.is_superadmin
   and not exists (
     select 1 from role_permissions x where x.role_id = rp.role_id and x.module = rp.module and x.action = 'export');
