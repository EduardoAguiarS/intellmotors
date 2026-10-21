-- 0007_fix_rls_helpers.sql
-- As helpers de RLS consultam staff_users, e a policy de staff_users chama as helpers:
-- sem security definer isso entra em recursão. Com security definer elas leem
-- staff_users/roles/role_permissions ignorando RLS (só retornam boolean, não vazam dados).

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_users where user_id = auth.uid() and active)
$$;

create or replace function is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from staff_users s join roles r on r.id = s.role_id
    where s.user_id = auth.uid() and s.active and r.is_superadmin)
$$;

create or replace function has_permission(p_module text, p_action text)
returns boolean language sql stable security definer set search_path = public as $$
  select is_superadmin() or exists (
    select 1 from staff_users s
    join role_permissions rp on rp.role_id = s.role_id
    where s.user_id = auth.uid() and s.active
      and rp.module = p_module and rp.action = p_action)
$$;

-- o próprio operador consegue ler sua linha mesmo antes de qualquer outra checagem
create policy staff_self on staff_users for select using (user_id = auth.uid());
