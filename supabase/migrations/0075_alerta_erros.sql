-- 0075: ALERTA DE ERROS (08/12/2026). Erro no servidor (página, ação do painel ou do checkout, rota) vira um registro
-- em app_errors e um aviso no celular dos Superadmins ("⚠️ Erro no site"). O mesmo erro (página + mensagem) avisa no
-- máximo 1 vez a cada 30 minutos. Guarda os últimos 30 dias. Só Superadmin lê; só o servidor grava.

alter table staff_notifications drop constraint if exists staff_notifications_topic_check;
alter table staff_notifications add constraint staff_notifications_topic_check
  check (topic in ('orders', 'support', 'inventory', 'releases', 'solar', 'agenda', 'system'));

create table if not exists app_errors (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  kind text not null,
  path text,
  message text not null,
  digest text,
  notified boolean not null default false
);
create index if not exists app_errors_created_idx on app_errors (created_at desc);
comment on table app_errors is 'Erros do servidor do site (alerta de erros, 0075). Últimos 30 dias.';

alter table app_errors enable row level security;
drop policy if exists app_errors_read on app_errors;
create policy app_errors_read on app_errors for select
  using (exists (select 1 from staff_users s join roles r on r.id = s.role_id
                  where s.user_id = auth.uid() and s.active and r.is_superadmin));
revoke all on app_errors from anon;
grant select on app_errors to authenticated;
grant select, insert, update, delete on app_errors to service_role;
grant usage, select on sequence app_errors_id_seq to service_role;

create or replace function report_app_error(p_kind text, p_path text, p_message text, p_digest text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_msg text := left(coalesce(p_message, 'erro sem mensagem'), 500);
  v_recent boolean;
  v_admins uuid[];
begin
  select exists (
    select 1 from app_errors
     where notified and coalesce(path, '') = coalesce(left(p_path, 300), '') and message = v_msg
       and created_at > now() - interval '30 minutes'
  ) into v_recent;
  select coalesce(array_agg(s.user_id), '{}') into v_admins
    from staff_users s join roles r on r.id = s.role_id
   where s.active and r.is_superadmin;
  insert into app_errors (kind, path, message, digest, notified)
  values (left(coalesce(p_kind, 'erro'), 20), left(p_path, 300), v_msg, left(p_digest, 100),
          not v_recent and coalesce(array_length(v_admins, 1), 0) > 0);
  if not v_recent then
    perform notify_users('system', '⚠️ Erro no site', coalesce(left(p_path, 60), '') || ' · ' || left(v_msg, 110),
                         '/admin/erros', null, v_admins);
  end if;
  delete from app_errors where created_at < now() - interval '30 days';
end $$;
revoke execute on function report_app_error(text, text, text, text) from public, anon, authenticated;
