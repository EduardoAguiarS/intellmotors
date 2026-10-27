-- 0026: convite de equipe por link (sem depender de e-mail).
--
-- O admin informa e-mail, nome e cargo. Se a pessoa já tem conta, entra na equipe na hora
-- (como antes). Se não tem, o painel gera um LINK ÚNICO que o admin manda pelo WhatsApp.
-- A pessoa abre o link, cria a senha (ou entra com o Google usando o mesmo e-mail) e já cai no painel.
--
-- Regras:
--   - vale 7 dias e só uma vez;
--   - um convite pendente por e-mail (convidar de novo substitui o anterior);
--   - o admin pode cancelar ou gerar um link novo a qualquer momento;
--   - quem aceita precisa estar com o MESMO e-mail do convite.
-- Ninguém lê esta tabela pelo navegador (sem políticas RLS): só o servidor, depois de checar a permissão.

create table if not exists staff_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  display_name text not null,
  role_id uuid not null references roles(id) on delete cascade,
  token text unique not null default encode(extensions.gen_random_bytes(24), 'hex'),
  invited_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- no máximo um convite em aberto por e-mail
create unique index if not exists staff_invites_one_open
  on staff_invites (email) where accepted_at is null and revoked_at is null;

alter table staff_invites enable row level security;
-- sem políticas: anon/authenticated não leem nem escrevem. O servidor usa a service role.
grant select, insert, update, delete on staff_invites to service_role;
