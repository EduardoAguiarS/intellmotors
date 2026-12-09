-- 0077: ONBOARDING DA EQUIPE (09/12/2026). Guarda quando a pessoa fechou as boas-vindas do painel ("Entendi"), para
-- não aparecer de novo em nenhum aparelho. Grava só o servidor (staff_users já é fechada para a API).
alter table staff_users add column if not exists onboarded_at timestamptz;
