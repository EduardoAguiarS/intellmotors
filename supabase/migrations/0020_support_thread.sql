-- 0020: número de chamado sorteado e conversa dentro do chamado.

-- ------------------------------------------------------------------
-- 1) Número do chamado: 6 dígitos sorteados, sem repetir (como os pedidos).
--    Não expõe quantos chamados a loja recebe nem deixa adivinhar o de outra pessoa.
-- ------------------------------------------------------------------
create or replace function gen_ticket_number() returns int language plpgsql volatile as $$
declare n int;
begin
  loop
    n := 100000 + floor(random() * 900000)::int;
    exit when not exists (select 1 from support_tickets where number = n);
  end loop;
  return n;
end $$;

alter table support_tickets alter column number drop identity if exists;
alter table support_tickets alter column number set default gen_ticket_number();

-- chamados que já existem (de teste) ganham número sorteado também
update support_tickets set number = gen_ticket_number() where number < 100000;

-- ------------------------------------------------------------------
-- 2) Conversa: mensagens do cliente e da equipe dentro do chamado
-- ------------------------------------------------------------------
create table if not exists support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  author text not null check (author in ('customer', 'staff')),
  author_id uuid references auth.users(id),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists support_messages_ticket_idx on support_messages (ticket_id, created_at);

-- "tem novidade": quem ainda não viu a última mensagem do outro lado
alter table support_tickets
  add column if not exists customer_unread boolean not null default false, -- equipe respondeu, cliente não viu
  add column if not exists staff_unread boolean not null default false,    -- cliente respondeu, equipe não viu
  add column if not exists last_message_at timestamptz;

alter table support_messages enable row level security;

drop policy if exists support_messages_owner_read on support_messages;
drop policy if exists support_messages_owner_insert on support_messages;
drop policy if exists support_messages_staff on support_messages;

-- cliente: lê as mensagens dos próprios chamados e escreve como "customer"
create policy support_messages_owner_read on support_messages for select using (
  exists (select 1 from support_tickets t where t.id = ticket_id and t.user_id = auth.uid())
);
create policy support_messages_owner_insert on support_messages for insert with check (
  author = 'customer' and author_id = auth.uid()
  and exists (select 1 from support_tickets t where t.id = ticket_id and t.user_id = auth.uid())
);
-- equipe com permissão de suporte: tudo
create policy support_messages_staff on support_messages for all
  using (has_permission('support', 'read'))
  with check (has_permission('support', 'write'));
