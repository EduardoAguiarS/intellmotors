-- 0062: VALORES DA VENDA SOLAR (pedido de 24/11/2026: "lançar vendas e orçamentos"; base do relatório de energia solar).
--
-- O pedido de orçamento (solar_quotes) passa a guardar:
--   proposal_cents  valor da proposta enviada ao cliente
--   system_kwp      potência do sistema proposto (kWp)
--   closed_cents    valor fechado (contrato)
--   closed_at       quando fechou: gravado sozinho ao ir para "Fechado" e apagado se sair de "Fechado"
--   lost_reason     motivo de não fechar
-- Pedidos já fechados antes desta migration recebem closed_at = última atualização (o valor pode ser completado depois).
-- Só ADICIONA colunas e um gatilho; as regras de acesso de solar_quotes continuam as mesmas.

alter table solar_quotes add column if not exists proposal_cents int
  check (proposal_cents is null or proposal_cents between 0 and 2000000000);
alter table solar_quotes add column if not exists closed_cents int
  check (closed_cents is null or closed_cents between 0 and 2000000000);
alter table solar_quotes add column if not exists closed_at timestamptz;
alter table solar_quotes add column if not exists system_kwp numeric(8, 2)
  check (system_kwp is null or system_kwp > 0);
alter table solar_quotes add column if not exists lost_reason text
  check (lost_reason is null or length(lost_reason) <= 300);

create index if not exists solar_quotes_closed_idx on solar_quotes (store_id, closed_at) where closed_at is not null;

create or replace function solar_quote_closed_at() returns trigger language plpgsql as $$
begin
  if new.status = 'won' then
    if tg_op = 'INSERT' or old.status is distinct from 'won' then new.closed_at := coalesce(new.closed_at, now()); end if;
  else
    new.closed_at := null;
  end if;
  return new;
end $$;

drop trigger if exists solar_quotes_closed_at on solar_quotes;
create trigger solar_quotes_closed_at before insert or update of status on solar_quotes
  for each row execute function solar_quote_closed_at();

update solar_quotes set closed_at = updated_at where status = 'won' and closed_at is null;
