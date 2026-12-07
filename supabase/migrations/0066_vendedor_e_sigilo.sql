-- 0066: VENDEDOR DA VENDA E SIGILO ENTRE VENDEDORES (decisões de 05/12/2026, docs/ROADMAP.md).
--
-- - Pedido ganha o vendedor (orders.seller_id). Venda manual: quem lança escolhe (já vem ele mesmo). Compra do site:
--   nasce sem vendedor; só quem tem "Atribuir e trocar o vendedor de qualquer venda" atribui. O vendedor só muda pelo
--   servidor (painel), que confere as regras; pela API, com a pessoa logada, o banco recusa (seller_change_server_only).
-- - Permissões especiais nos cargos (role_permissions.action, além de read/write):
--     orders:team           ver as vendas da equipe toda (sem isso: só as próprias e as do site ainda sem vendedor)
--     orders:change_seller  trocar o vendedor de venda manual ainda não entregue, cancelada ou expirada
--     orders:assign_seller  atribuir e trocar o vendedor de qualquer venda (gestor)
--     solar:team            ver os orçamentos da equipe toda (sem isso: só os próprios e os novos sem responsável)
--     solar:assign_seller   trocar o responsável de qualquer orçamento, inclusive Fechado (gestor)
-- - Sigilo no banco (políticas restritivas). Itens e pagamentos seguem o pedido: as regras deles leem orders.
-- - Para não mudar o dia a dia de quem já usa: todo cargo que já via pedidos ou energia solar ganha "ver a equipe toda",
--   MENOS o cargo Vendedor, que passa a ver só o dele. Superadmin pode tudo.
-- - Vendas manuais antigas: o vendedor é quem lançou (audit_log order.manual_create).
-- - Depois de Fechado, o responsável do orçamento solar só muda com solar:assign_seller (solar_owner_locked).

-- ------------------------------------------------------------------
-- Permissões especiais
-- ------------------------------------------------------------------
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
  check (action in ('read', 'write', 'team', 'change_seller', 'assign_seller'));

insert into role_permissions (role_id, module, action)
select distinct rp.role_id, rp.module, 'team'
  from role_permissions rp
  join roles r on r.id = rp.role_id
 where rp.module in ('orders', 'solar') and rp.action = 'read'
   and not r.is_superadmin and r.name <> 'Vendedor'
   and not exists (
     select 1 from role_permissions x where x.role_id = rp.role_id and x.module = rp.module and x.action = 'team');

-- ------------------------------------------------------------------
-- Vendedor do pedido
-- ------------------------------------------------------------------
alter table orders add column if not exists seller_id uuid references auth.users(id) on delete set null;
create index if not exists orders_seller_idx on orders (seller_id, created_at desc);

update orders o
   set seller_id = a.actor
  from audit_log a
 where a.action = 'order.manual_create' and a.entity_id::text = o.id::text
   and o.channel = 'manual' and o.seller_id is null
   and exists (select 1 from auth.users u where u.id = a.actor);

create or replace function orders_seller_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.seller_id is distinct from old.seller_id and auth.uid() is not null then
    raise exception 'seller_change_server_only'
      using hint = 'O vendedor da venda só muda pelo painel, que confere quem pode trocar.';
  end if;
  return new;
end $$;

drop trigger if exists orders_seller_guard on orders;
create trigger orders_seller_guard before update of seller_id on orders
  for each row execute function orders_seller_guard();

-- sigilo: sem "ver a equipe toda", a pessoa da equipe vê e mexe só nas vendas dela e nas ainda sem vendedor
drop policy if exists orders_seller_read on orders;
create policy orders_seller_read on orders as restrictive for select
  using (not is_staff() or user_id = auth.uid() or seller_id is null or seller_id = auth.uid()
         or has_permission('orders', 'team'));
drop policy if exists orders_seller_write on orders;
create policy orders_seller_write on orders as restrictive for update
  using (not is_staff() or seller_id is null or seller_id = auth.uid() or has_permission('orders', 'team'));

-- ------------------------------------------------------------------
-- Responsável do orçamento solar (handled_by)
-- ------------------------------------------------------------------
drop policy if exists solar_quotes_owner_scope on solar_quotes;
create policy solar_quotes_owner_scope on solar_quotes as restrictive for all
  using (not is_staff() or user_id = auth.uid() or handled_by is null or handled_by = auth.uid()
         or has_permission('solar', 'team'))
  with check (not is_staff() or user_id = auth.uid() or handled_by is null or handled_by = auth.uid()
              or has_permission('solar', 'team'));

create or replace function solar_owner_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.handled_by is distinct from old.handled_by and old.status = 'won' and old.handled_by is not null
     and auth.uid() is not null and not has_permission('solar', 'assign_seller') then
    raise exception 'solar_owner_locked'
      using hint = 'Depois de Fechado, só o gestor troca o responsável.';
  end if;
  return new;
end $$;

drop trigger if exists solar_owner_guard on solar_quotes;
create trigger solar_owner_guard before update of handled_by on solar_quotes
  for each row execute function solar_owner_guard();
