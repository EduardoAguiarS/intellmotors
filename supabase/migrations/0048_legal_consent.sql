-- 0048: aceite dos Termos de uso e da Política de privacidade + escolha de ofertas (LGPD · ROADMAP F1, 22/11/2026).
--
-- profiles: versão aceita e quando (legal_version, legal_accepted_at); ofertas por WhatsApp/e-mail com
-- consentimento próprio, desligado por padrão (marketing_opt_in, marketing_opt_in_at).
-- legal_acceptances: histórico de cada aceite (prova do consentimento). O cliente lê só o próprio histórico e
-- NÃO escreve nele: só o servidor (chave de serviço) registra, em src/lib/legal-consent.ts.
-- A versão vigente fica em src/lib/legal-version.ts; mudou = clientes aceitam de novo (/aceitar-termos).

alter table profiles
  add column if not exists legal_version text,
  add column if not exists legal_accepted_at timestamptz,
  add column if not exists marketing_opt_in boolean not null default false,
  add column if not exists marketing_opt_in_at timestamptz;

create table if not exists legal_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null,
  source text not null check (source in ('signup', 'first_access', 'update')),
  user_agent text,
  accepted_at timestamptz not null default now()
);
create index if not exists legal_acceptances_user_idx on legal_acceptances (user_id, accepted_at desc);

alter table legal_acceptances enable row level security;
drop policy if exists legal_acceptances_own_read on legal_acceptances;
create policy legal_acceptances_own_read on legal_acceptances for select using (user_id = auth.uid());
-- sem política de insert/update/delete: só a chave de serviço escreve
