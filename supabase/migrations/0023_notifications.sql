-- 0023: notificações do cliente (sininho no topo da loja).
-- Criadas pelo próprio banco (gatilhos), então qualquer caminho que mude um pedido ou
-- responda um chamado avisa o cliente, sem depender de cada tela lembrar.

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('order', 'support')),
  title text not null,
  body text,
  link text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user_idx on notifications (user_id, created_at desc);

alter table notifications enable row level security;
drop policy if exists notifications_owner_read on notifications;
drop policy if exists notifications_owner_update on notifications;
-- o cliente vê e marca como lidas só as próprias (ninguém cria pelo navegador: só os gatilhos)
create policy notifications_owner_read on notifications for select using (user_id = auth.uid());
create policy notifications_owner_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- tempo real: o sininho recebe na hora, sem recarregar a página
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'notifications') then
    alter publication supabase_realtime add table notifications;
  end if;
end $$;

-- ------------------------------------------------------------------
-- Pedido mudou de status
-- ------------------------------------------------------------------
create or replace function notify_order_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_title text; v_body text;
begin
  if new.user_id is null or new.status is not distinct from old.status then return new; end if;
  case new.status::text
    when 'paid' then v_title := 'Pagamento confirmado'; v_body := 'Pedido #' || new.number || ': já estamos separando seus itens.';
    when 'preparing' then v_title := 'Pedido em separação'; v_body := 'Pedido #' || new.number || ' está sendo preparado.';
    when 'out_for_delivery' then v_title := 'Seu pedido saiu para entrega'; v_body := 'Pedido #' || new.number || ' está a caminho.';
    when 'ready_for_pickup' then v_title := 'Pronto para retirada'; v_body := 'Pedido #' || new.number || ' já está na loja esperando você.';
    when 'delivered' then v_title := 'Pedido entregue'; v_body := 'Pedido #' || new.number || ' foi entregue. Aproveite!';
    when 'cancelled' then v_title := 'Pedido cancelado'; v_body := 'Pedido #' || new.number || ' foi cancelado.';
    when 'expired' then v_title := 'Pedido expirou'; v_body := 'O prazo de pagamento do pedido #' || new.number || ' passou e os itens voltaram ao estoque.';
    else return new;
  end case;
  insert into notifications (user_id, kind, title, body, link)
  values (new.user_id, 'order', v_title, v_body, '/pedido/' || new.id);
  return new;
end $$;

drop trigger if exists orders_notify_status on orders;
create trigger orders_notify_status after update of status on orders
  for each row execute function notify_order_status();

-- ------------------------------------------------------------------
-- Equipe respondeu o chamado
-- ------------------------------------------------------------------
create or replace function notify_support_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare t support_tickets;
begin
  if new.author <> 'staff' then return new; end if;
  select * into t from support_tickets where id = new.ticket_id;
  if t.user_id is null then return new; end if;
  insert into notifications (user_id, kind, title, body, link)
  values (t.user_id, 'support', 'Nova resposta no chamado #' || t.number, left(new.body, 140), '/suporte/' || t.id);
  return new;
end $$;

drop trigger if exists support_messages_notify on support_messages;
create trigger support_messages_notify after insert on support_messages
  for each row execute function notify_support_reply();

-- ------------------------------------------------------------------
-- Chamado resolvido
-- ------------------------------------------------------------------
create or replace function notify_support_resolved() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is null or new.status is not distinct from old.status or new.status::text <> 'resolved' then return new; end if;
  insert into notifications (user_id, kind, title, body, link)
  values (new.user_id, 'support', 'Chamado #' || new.number || ' resolvido',
          'Se ainda precisar de ajuda, é só responder na conversa.', '/suporte/' || new.id);
  return new;
end $$;

drop trigger if exists support_tickets_notify_resolved on support_tickets;
create trigger support_tickets_notify_resolved after update of status on support_tickets
  for each row execute function notify_support_resolved();
