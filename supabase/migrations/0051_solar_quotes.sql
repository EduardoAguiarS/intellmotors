-- 0051: ENERGIA SOLAR · pedidos de orçamento pelo site (ROADMAP B1, decidido em 23/11/2026).
--
-- - Sem login: o formulário passa pelo SERVIDOR (chave de serviço), que confere os dados e limita envios.
--   Por isso NÃO há regra de inserção pelo navegador: visitante e cliente não gravam direto.
-- - Foto da conta de luz OU consumo/valor: um dos dois é obrigatório (regra no banco).
-- - Foto em arquivo PRIVADO (solar-bills), sem regra de leitura: só o servidor lê, e o painel mostra por link
--   temporário depois de conferir a permissão e a loja. A conta de luz tem nome, endereço e número do cliente (LGPD).
-- - Perguntas configuráveis pelo painel, por tipo de cliente; o pedido guarda uma CÓPIA do texto da pergunta e da
--   resposta (mudar a pergunta depois não estraga pedidos antigos).
-- - Permissão nova nos cargos: área "solar" (Energia solar). Aviso no celular para quem tem a área, na loja do pedido.

do $$ begin
  create type solar_customer_type as enum ('residencial', 'comercial', 'rural', 'industrial');
exception when duplicate_object then null; end $$;

do $$ begin
  create type solar_quote_status as enum ('new', 'analyzing', 'sent', 'won', 'lost');
exception when duplicate_object then null; end $$;

do $$ begin
  create type solar_question_kind as enum ('choice', 'multi', 'yes_no', 'number', 'text');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------------
-- Perguntas configuráveis
-- ------------------------------------------------------------------
create table if not exists solar_questions (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(label) between 3 and 200),
  help text check (help is null or length(help) <= 300),
  kind solar_question_kind not null,
  options text[] not null default '{}',                   -- para "choice" e "multi"
  required boolean not null default false,
  audience solar_customer_type[] not null default '{}',   -- vazio = para todos os tipos de cliente
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint solar_questions_options_ck check (kind not in ('choice', 'multi') or cardinality(options) >= 2)
);

-- ------------------------------------------------------------------
-- Pedidos de orçamento
-- ------------------------------------------------------------------
create table if not exists solar_quotes (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  store_id uuid not null references stores(id),
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (length(name) between 2 and 120),
  whatsapp text not null check (whatsapp ~ '^55[0-9]{10,11}$'),
  email text check (email is null or length(email) <= 200),
  city text not null check (length(city) between 2 and 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  cep text check (cep is null or cep ~ '^[0-9]{8}$'),
  address text check (address is null or length(address) <= 300),
  customer_type solar_customer_type not null,
  bill_path text,
  bill_kwh int check (bill_kwh is null or bill_kwh between 1 and 1000000),
  bill_value_cents int check (bill_value_cents is null or bill_value_cents between 100 and 100000000),
  answers jsonb not null default '[]'::jsonb,
  message text check (message is null or length(message) <= 2000),
  status solar_quote_status not null default 'new',
  admin_note text check (admin_note is null or length(admin_note) <= 4000),
  handled_by uuid references auth.users(id) on delete set null,
  legal_version text,
  constraint solar_quotes_bill_ck check (bill_path is not null or bill_kwh is not null or bill_value_cents is not null)
);

create index if not exists solar_quotes_store_status_idx on solar_quotes (store_id, status, created_at desc);
create index if not exists solar_quotes_user_idx on solar_quotes (user_id);
create index if not exists solar_quotes_whatsapp_idx on solar_quotes (whatsapp, created_at desc);

create or replace function solar_touch() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists solar_questions_touch on solar_questions;
create trigger solar_questions_touch before update on solar_questions for each row execute function solar_touch();
drop trigger if exists solar_quotes_touch on solar_quotes;
create trigger solar_quotes_touch before update on solar_quotes for each row execute function solar_touch();

-- ------------------------------------------------------------------
-- Regras de acesso
-- ------------------------------------------------------------------
alter table solar_questions enable row level security;

drop policy if exists solar_questions_read on solar_questions;
create policy solar_questions_read on solar_questions for select
  using (active or has_permission('solar', 'read'));
drop policy if exists solar_questions_staff on solar_questions;
create policy solar_questions_staff on solar_questions for all
  using (has_permission('solar', 'write')) with check (has_permission('solar', 'write'));

alter table solar_quotes enable row level security;

-- sem regra de inserção: o formulário grava pelo servidor
drop policy if exists solar_quotes_owner on solar_quotes;
create policy solar_quotes_owner on solar_quotes for select using (user_id = auth.uid());
drop policy if exists solar_quotes_staff_read on solar_quotes;
create policy solar_quotes_staff_read on solar_quotes for select using (has_permission('solar', 'read'));
drop policy if exists solar_quotes_staff_write on solar_quotes;
create policy solar_quotes_staff_write on solar_quotes for update
  using (has_permission('solar', 'write')) with check (has_permission('solar', 'write'));
-- a equipe só vê e mexe nos pedidos das lojas dela (mesmo padrão da 0036)
drop policy if exists solar_quotes_store_scope on solar_quotes;
create policy solar_quotes_store_scope on solar_quotes as restrictive for all
  using (not is_staff() or user_id = auth.uid() or can_store(store_id))
  with check (not is_staff() or user_id = auth.uid() or can_store(store_id));

-- ------------------------------------------------------------------
-- Arquivo privado das contas de luz (sem regras: só o servidor lê e grava)
-- ------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('solar-bills', 'solar-bills', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- ------------------------------------------------------------------
-- Aviso no celular da equipe (área "solar", na loja do pedido)
-- ------------------------------------------------------------------
create or replace function staff_push_solar_quote() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform notify_staff('solar', '☀️ Orçamento solar #' || new.number,
      coalesce(nullif(split_part(new.name, ' ', 1), ''), 'Cliente') || ' · ' || new.city || ' · ' ||
        case new.customer_type::text
          when 'residencial' then 'casa' when 'comercial' then 'comércio'
          when 'rural' then 'propriedade rural' else 'indústria' end ||
        coalesce(' · conta de ' || brl_text(new.bill_value_cents), '') ||
        case when new.bill_path is not null then ' · com foto da conta' else '' end,
      '/admin/solar/' || new.id, new.store_id);
  exception when others then
    raise warning 'push da equipe (orçamento solar %): %', new.number, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists solar_quotes_push on solar_quotes;
create trigger solar_quotes_push after insert on solar_quotes for each row execute function staff_push_solar_quote();

-- ------------------------------------------------------------------
-- Perguntas iniciais (só num banco sem perguntas; a loja edita pelo painel)
-- ------------------------------------------------------------------
insert into solar_questions (label, help, kind, options, required, audience, sort_order)
select v.label, v.help, v.kind::solar_question_kind, v.options, v.required, v.audience::solar_customer_type[], v.sort_order
  from (values
    ('Tipo de telhado', null::text, 'choice',
      array['Cerâmica', 'Fibrocimento (Eternit)', 'Metálico', 'Laje', 'Não sei'], true, '{}', 10),
    ('O que você quer com a energia solar?', 'Pode marcar mais de uma opção.', 'multi',
      array['Diminuir a conta de luz', 'Instalar ar-condicionado', 'Ligar mais aparelhos', 'Bomba d’água ou irrigação', 'Outro'], false, '{}', 20),
    ('Já tem ar-condicionado hoje?', null, 'yes_no', '{}'::text[], false, '{}', 30),
    ('Quantos ar-condicionados quer instalar?', 'Se não pretende instalar, deixe em branco.', 'number', '{}'::text[], false, '{}', 40),
    ('Tipo de ligação da energia', 'Aparece na conta de luz. Se não souber, marque "Não sei".', 'choice',
      array['Monofásica', 'Bifásica', 'Trifásica', 'Não sei'], false, '{}', 50),
    ('Usa bomba d’água ou irrigação?', null, 'yes_no', '{}'::text[], false, '{rural}', 60),
    ('Em que horário o lugar mais funciona?', null, 'choice',
      array['Manhã', 'Tarde', 'Noite', 'O dia todo'], false, '{comercial,industrial}', 70)
  ) as v(label, help, kind, options, required, audience, sort_order)
 where not exists (select 1 from solar_questions);

comment on table solar_quotes is 'Pedidos de orçamento de energia solar (ROADMAP B1). Gravados pelo servidor; equipe da área "solar", só das lojas dela.';
comment on table solar_questions is 'Perguntas do orçamento solar, configuráveis pelo painel, por tipo de cliente (vazio = todos).';
