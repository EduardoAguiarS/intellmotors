-- 0057: AGENDA (ROADMAP B4, decidido em 23/11/2026): visita técnica, instalação, manutenção e homologação.
-- - Instaladores = equipe do painel (appointment_staff). O instalador vê os compromissos DELE mesmo sem a área "agenda"
--   e só muda status e observações; data, cliente e equipe só quem tem agenda/write. Tudo só nas lojas da pessoa.
-- - Avisos no celular para PESSOAS (staff_notifications.user_ids): ao ser escalado, ao remarcar, ao cancelar e
--   lembrete às 18h (Brasília) da véspera (pg_cron).

do $$ begin
  create type appointment_kind as enum ('visita', 'instalacao', 'manutencao', 'homologacao');
exception when duplicate_object then null; end $$;
do $$ begin
  create type appointment_status as enum ('agendado', 'em_andamento', 'concluido', 'cancelado');
exception when duplicate_object then null; end $$;

create table if not exists appointments (
  id uuid primary key default gen_random_uuid(),
  kind appointment_kind not null,
  status appointment_status not null default 'agendado',
  store_id uuid not null references stores(id),
  quote_id uuid references solar_quotes(id) on delete set null,
  title text not null check (length(title) between 2 and 160),
  customer_name text check (customer_name is null or length(customer_name) <= 120),
  customer_whatsapp text check (customer_whatsapp is null or customer_whatsapp ~ '^55[0-9]{10,11}$'),
  address text check (address is null or length(address) <= 300),
  city text check (city is null or length(city) <= 80),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  notes text check (notes is null or length(notes) <= 4000),
  rescheduled_count int not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_time_ck check (ends_at > starts_at and ends_at <= starts_at + interval '7 days')
);
create index if not exists appointments_store_time_idx on appointments (store_id, starts_at);
create index if not exists appointments_quote_idx on appointments (quote_id);

create table if not exists appointment_staff (
  appointment_id uuid not null references appointments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (appointment_id, user_id)
);
create index if not exists appointment_staff_user_idx on appointment_staff (user_id);

-- a pessoa está escalada neste compromisso?
create or replace function is_assigned(p_appointment uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from appointment_staff where appointment_id = p_appointment and user_id = auth.uid());
$$;

-- ------------------------------------------------------------------
-- Regras de acesso
-- ------------------------------------------------------------------
alter table appointments enable row level security;
drop policy if exists appointments_read on appointments;
create policy appointments_read on appointments for select
  using ((has_permission('agenda', 'read') and can_store(store_id)) or is_assigned(id));
drop policy if exists appointments_insert on appointments;
create policy appointments_insert on appointments for insert
  with check (has_permission('agenda', 'write') and can_store(store_id));
drop policy if exists appointments_update on appointments;
create policy appointments_update on appointments for update
  using ((has_permission('agenda', 'write') and can_store(store_id)) or is_assigned(id))
  with check ((has_permission('agenda', 'write') and can_store(store_id)) or is_assigned(id));
-- sem regra de apagar: cancela-se (o histórico fica)

alter table appointment_staff enable row level security;
drop policy if exists appointment_staff_read on appointment_staff;
create policy appointment_staff_read on appointment_staff for select
  using (user_id = auth.uid() or exists (select 1 from appointments a where a.id = appointment_id and has_permission('agenda', 'read') and can_store(a.store_id)));
drop policy if exists appointment_staff_write on appointment_staff;
create policy appointment_staff_write on appointment_staff for all
  using (exists (select 1 from appointments a where a.id = appointment_id and has_permission('agenda', 'write') and can_store(a.store_id)))
  with check (exists (select 1 from appointments a where a.id = appointment_id and has_permission('agenda', 'write') and can_store(a.store_id)));

-- instalador sem "agenda/write": só status, conclusão e observações
create or replace function appointments_guard() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.starts_at is distinct from old.starts_at and old.status <> 'cancelado' then
    new.rescheduled_count := old.rescheduled_count + 1;
  end if;
  if new.status = 'concluido' and old.status <> 'concluido' then new.completed_at := now(); end if;
  if auth.uid() is not null and not has_permission('agenda', 'write') then
    if (new.kind, new.store_id, new.quote_id, new.title, new.customer_name, new.customer_whatsapp, new.address, new.city, new.starts_at, new.ends_at)
       is distinct from
       (old.kind, old.store_id, old.quote_id, old.title, old.customer_name, old.customer_whatsapp, old.address, old.city, old.starts_at, old.ends_at) then
      raise exception 'Só quem organiza a agenda pode mudar data, cliente ou tipo do compromisso.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists appointments_guard on appointments;
create trigger appointments_guard before update on appointments for each row execute function appointments_guard();

-- ------------------------------------------------------------------
-- Avisos para pessoas específicas
-- ------------------------------------------------------------------
alter table staff_notifications add column if not exists user_ids uuid[];
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.staff_notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%topic%'
  loop
    execute format('alter table public.staff_notifications drop constraint %I', c);
  end loop;
end $$;
alter table staff_notifications add constraint staff_notifications_topic_check
  check (topic in ('orders', 'support', 'inventory', 'releases', 'solar', 'agenda'));

create or replace function notify_users(p_topic text, p_title text, p_body text, p_url text, p_store uuid, p_users uuid[])
returns void language sql security definer set search_path = public as $$
  insert into staff_notifications (topic, title, body, url, store_id, user_ids)
  select p_topic, p_title, left(p_body, 180), coalesce(p_url, '/admin'), p_store, p_users
   where coalesce(array_length(p_users, 1), 0) > 0;
$$;

create or replace function appointment_label(a appointments) returns text language sql stable as $$
  select case a.kind::text when 'visita' then 'Visita técnica' when 'instalacao' then 'Instalação'
                           when 'manutencao' then 'Manutenção' else 'Homologação' end
         || ' · ' || to_char(a.starts_at at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI')
         || ' · ' || a.title;
$$;

-- escalado: avisa a pessoa
create or replace function appointment_staff_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare a appointments;
begin
  begin
    select * into a from appointments where id = new.appointment_id;
    if a.status <> 'cancelado' then
      perform notify_users('agenda', '📅 Novo compromisso', appointment_label(a) || coalesce(' · ' || a.city, ''),
                           '/admin/agenda/' || a.id, a.store_id, array[new.user_id]);
    end if;
  exception when others then raise warning 'push da agenda (escala): %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists appointment_staff_push on appointment_staff;
create trigger appointment_staff_push after insert on appointment_staff for each row execute function appointment_staff_push();

-- remarcado ou cancelado: avisa a equipe escalada
create or replace function appointments_push() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_users uuid[];
begin
  begin
    select array_agg(user_id) into v_users from appointment_staff where appointment_id = new.id;
    if new.status = 'cancelado' and old.status <> 'cancelado' then
      perform notify_users('agenda', '📅 Cancelado', appointment_label(new), '/admin/agenda/' || new.id, new.store_id, v_users);
    elsif new.starts_at is distinct from old.starts_at and new.status <> 'cancelado' then
      perform notify_users('agenda', '📅 Remarcado', appointment_label(new), '/admin/agenda/' || new.id, new.store_id, v_users);
    end if;
  exception when others then raise warning 'push da agenda: %', sqlerrm;
  end;
  return new;
end $$;
drop trigger if exists appointments_push on appointments;
create trigger appointments_push after update on appointments for each row execute function appointments_push();

-- lembrete da véspera: um aviso por pessoa com os compromissos de amanhã (dia de Brasília)
create or replace function appointments_reminder() returns int
language plpgsql security definer set search_path = public as $$
declare r record; v_dia date := (now() at time zone 'America/Sao_Paulo')::date + 1; v_n int := 0;
begin
  for r in
    select s.user_id, count(*) as n,
           string_agg(to_char(a.starts_at at time zone 'America/Sao_Paulo', 'HH24:MI') || ' ' || a.title, ' · ' order by a.starts_at) as lista,
           min(a.store_id::text)::uuid as store_id
      from appointments a join appointment_staff s on s.appointment_id = a.id
     where a.status in ('agendado', 'em_andamento')
       and (a.starts_at at time zone 'America/Sao_Paulo')::date = v_dia
     group by s.user_id
  loop
    perform notify_users('agenda', '📅 Amanhã: ' || r.n || case when r.n = 1 then ' compromisso' else ' compromissos' end,
                         r.lista, '/admin/agenda?dia=' || to_char(v_dia, 'YYYY-MM-DD'), r.store_id, array[r.user_id]);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- todo dia às 18h de Brasília (21h UTC); mesmo nome substitui o agendamento anterior
select cron.schedule('agenda-lembrete', '0 21 * * *', $$select appointments_reminder()$$);

comment on table appointments is 'Agenda (ROADMAP B4): visita técnica, instalação, manutenção e homologação, por loja.';
comment on table appointment_staff is 'Quem está escalado em cada compromisso (equipe do painel).';
comment on column staff_notifications.user_ids is 'Aviso só para estas pessoas (agenda). Vazio = todos da área na loja.';
