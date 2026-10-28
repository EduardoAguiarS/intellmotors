-- 0035: MULTILOJA · etapa 3c. O convite de equipe leva as lojas da pessoa.
--
-- all_stores = true  → a pessoa vê todas as lojas (padrão, igual ao que já existia)
-- all_stores = false → vê só as lojas em store_ids (viram linhas em staff_store_access quando ela aceita)
-- Superadmin vê todas sempre, independentemente disto.

alter table staff_invites add column if not exists all_stores boolean not null default true;
alter table staff_invites add column if not exists store_ids uuid[] not null default '{}';

alter table staff_invites drop constraint if exists staff_invites_stores_chk;
alter table staff_invites add constraint staff_invites_stores_chk
  check (all_stores or cardinality(store_ids) > 0);
