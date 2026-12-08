-- 0073: AGENDA: RESPONSÁVEL, COBRANÇA DE ATRASO E ASSINATURA (decisões de 07/12/2026).
--
-- - appointments.responsible_id: uma pessoa da loja (além da equipe escalada) que responde pelo compromisso. Recebe aviso
--   ao ser definida e é quem é cobrado se o compromisso passar do horário.
-- - Atraso: a cada 15 min, compromisso Agendado ou Em andamento que terminou há mais de 30 min gera UM aviso
--   "Atualize o compromisso" (responsável + equipe escalada; sem ninguém, quem criou). Ninguém muda o status sozinho.
--   Remarcar para depois volta a valer (overdue_notified_at < ends_at). Só olha os últimos 14 dias.
-- - Assinatura do cliente: anexo do orçamento (0072), também pela Agenda (equipe escalada pode anexar).

alter table appointments add column if not exists responsible_id uuid references auth.users(id) on delete set null;
alter table appointments add column if not exists overdue_notified_at timestamptz;

create or replace function appointments_responsible_push() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.responsible_id is not null and (tg_op = 'INSERT' or new.responsible_id is distinct from old.responsible_id) then
    perform notify_users('agenda', '📅 Você é o responsável', appointment_label(new) || coalesce(' · ' || new.city, ''),
                         '/admin/agenda/' || new.id, new.store_id, array[new.responsible_id]);
  end if;
  return null;
end $$;
drop trigger if exists appointments_responsible_push on appointments;
create trigger appointments_responsible_push after insert or update of responsible_id on appointments
  for each row execute function appointments_responsible_push();

create or replace function appointments_overdue_check() returns int
language plpgsql security definer set search_path = public as $$
declare
  a appointments;
  v_users uuid[];
  n int := 0;
begin
  for a in
    select * from appointments
     where status in ('agendado', 'em_andamento')
       and ends_at < now() - interval '30 minutes'
       and ends_at > now() - interval '14 days'
       and (overdue_notified_at is null or overdue_notified_at < ends_at)
  loop
    select coalesce(array_agg(user_id), '{}') into v_users from appointment_staff where appointment_id = a.id;
    if a.responsible_id is not null and not (a.responsible_id = any (v_users)) then
      v_users := array[a.responsible_id] || v_users;
    end if;
    if coalesce(array_length(v_users, 1), 0) = 0 and a.created_by is not null then
      v_users := array[a.created_by];
    end if;
    if coalesce(array_length(v_users, 1), 0) > 0 then
      perform notify_users('agenda', '⏰ Atualize o compromisso',
                           appointment_label(a) || ' passou do horário. Concluído, em andamento ou remarcar?',
                           '/admin/agenda/' || a.id, a.store_id, v_users);
    end if;
    update appointments set overdue_notified_at = now() where id = a.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function appointments_overdue_check() from public, anon, authenticated;

select cron.schedule('agenda-atrasados', '*/15 * * * *', $$select appointments_overdue_check()$$);
