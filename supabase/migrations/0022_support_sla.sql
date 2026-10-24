-- 0022: prazo de resposta dos chamados (24 h).
-- awaiting_since = desde quando o chamado espera resposta da equipe.
--   abre o chamado            -> agora
--   cliente responde          -> mantém o que já estava (não estica o prazo); se estava vazio, agora
--   equipe responde           -> vazio (não está mais esperando)
--   resolvido                 -> vazio
--   reaberto                  -> agora
-- O prazo é awaiting_since + 24 h (a regra fica em src/lib/support.ts).

alter table support_tickets add column if not exists awaiting_since timestamptz default now();

-- chamados que já existem: calcula a partir do que aconteceu
update support_tickets t set awaiting_since =
  case
    when t.status = 'resolved' then null
    when t.staff_unread then coalesce(t.last_message_at, t.created_at)
    when not exists (select 1 from support_messages m where m.ticket_id = t.id and m.author = 'staff') then t.created_at
    else null
  end;

create index if not exists support_tickets_awaiting_idx on support_tickets (awaiting_since) where awaiting_since is not null;
