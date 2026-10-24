-- 0019: atendimento dos chamados no painel.
alter table support_tickets
  add column if not exists admin_note text,          -- anotação interna (o cliente não vê)
  add column if not exists resolved_at timestamptz;

create index if not exists support_tickets_status_idx on support_tickets (status, created_at desc);
