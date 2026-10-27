-- 0028: notificações (push) para a equipe no celular.
--
-- Como funciona:
--   1) Algo acontece na loja (pedido pago, chamado novo…) → um gatilho do banco grava um aviso em
--      staff_notifications (a "caixa de saída", que também serve de histórico no painel).
--   2) Gravou aviso → o banco chama o site (/api/push/dispatch) na hora, pelo pg_net.
--   3) O site manda o push para os aparelhos (push_subscriptions) de quem tem permissão
--      naquela área do painel e não silenciou aquele tipo de aviso.
--   Se o site não responder, a rotina de 1 em 1 minuto tenta de novo (avisos de até 1 dia).
--
-- Tipos de aviso (topic) = áreas de permissão do painel:
--   orders     pedido pago, pedido "combinar com o vendedor", pagamento que precisa de atenção
--   support    chamado novo, cliente respondeu
--   inventory  estoque baixo, esgotou
--   releases   pedido de entrega fora da área
--
-- CONFIGURAÇÃO (uma vez por ambiente; sem isso os avisos ficam só no histórico do painel):
--   select vault.create_secret('https://SEU_DOMINIO', 'site_url');
--   select vault.create_secret('MESMO_VALOR_DO_PUSH_DISPATCH_SECRET', 'push_dispatch_secret');
-- Passo a passo em docs/DOCUMENTACAO.md (anexo técnico → Notificações push).

-- ------------------------------------------------------------------
-- Aparelhos inscritos (um por navegador/app instalado)
-- ------------------------------------------------------------------
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index if not exists push_subscriptions_user_idx on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;
drop policy if exists push_subscriptions_owner on push_subscriptions;
-- cada pessoa da equipe vê e mexe só nos próprios aparelhos
create policy push_subscriptions_owner on push_subscriptions for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and is_staff());
grant select, insert, update, delete on push_subscriptions to authenticated, service_role;

-- Tipos de aviso que a pessoa silenciou (vale para todos os aparelhos dela)
alter table staff_users add column if not exists push_muted text[] not null default '{}';

-- ------------------------------------------------------------------
-- Caixa de saída / histórico
-- ------------------------------------------------------------------
create table if not exists staff_notifications (
  id bigserial primary key,
  topic text not null check (topic in ('orders', 'support', 'inventory', 'releases')),
  title text not null,
  body text,
  url text not null default '/admin',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts int not null default 0
);
create index if not exists staff_notifications_recent_idx on staff_notifications (created_at desc);
create index if not exists staff_notifications_pending_idx on staff_notifications (id) where sent_at is null;

alter table staff_notifications enable row level security;
drop policy if exists staff_notifications_read on staff_notifications;
-- histórico no painel: cada um vê os avisos das áreas que o cargo dele enxerga
create policy staff_notifications_read on staff_notifications for select using (has_permission(topic, 'read'));
grant select on staff_notifications to authenticated;
grant select, insert, update, delete on staff_notifications to service_role;
grant usage, select on sequence staff_notifications_id_seq to service_role;

-- ------------------------------------------------------------------
-- Utilitários
-- ------------------------------------------------------------------
create or replace function brl_text(p_cents int) returns text language sql immutable as $$
  select 'R$ ' || replace(replace(replace(to_char(coalesce(p_cents, 0) / 100.0, 'FM999,999,990.00'), ',', '#'), '.', ','), '#', '.')
$$;

create or replace function notify_staff(p_topic text, p_title text, p_body text, p_url text) returns void
language sql security definer set search_path = public as $$
  insert into staff_notifications (topic, title, body, url) values (p_topic, p_title, left(p_body, 180), coalesce(p_url, '/admin'));
$$;
revoke execute on function notify_staff(text, text, text, text) from public, anon, authenticated;

-- O site pega os avisos pendentes de forma "atômica": dois envios ao mesmo tempo nunca mandam o mesmo aviso duas vezes
create or replace function claim_staff_notifications(p_limit int default 50) returns setof staff_notifications
language sql security definer set search_path = public as $$
  update staff_notifications n
     set sent_at = now(), attempts = n.attempts + 1
   where n.id in (
     select id from staff_notifications
      where sent_at is null and created_at > now() - interval '1 day'
      order by id
      limit p_limit
      for update skip locked)
  returning n.*;
$$;
revoke execute on function claim_staff_notifications(int) from public, anon, authenticated;

-- Chama o site para enviar (só se houver aviso pendente e a configuração do Vault existir)
create extension if not exists pg_net;
create or replace function dispatch_staff_push() returns bigint
language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text; v_request bigint;
begin
  if not exists (select 1 from staff_notifications where sent_at is null and created_at > now() - interval '1 day') then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'site_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if v_url is null or v_secret is null then return null; end if;
  select net.http_post(
    url := rtrim(v_url, '/') || '/api/push/dispatch',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  ) into v_request;
  return v_request;
end $$;
revoke execute on function dispatch_staff_push() from public, anon, authenticated;

create or replace function staff_notifications_dispatch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform dispatch_staff_push();
  return null;
end $$;
drop trigger if exists staff_notifications_dispatch on staff_notifications;
-- uma chamada por comando (se um comando gravar vários avisos, vai tudo junto)
create trigger staff_notifications_dispatch after insert on staff_notifications
  for each statement execute function staff_notifications_dispatch();

-- nova tentativa a cada minuto (site fora do ar, deploy no meio…)
select cron.schedule('staff-push-retry', '* * * * *', $$select dispatch_staff_push()$$);

-- ------------------------------------------------------------------
-- Gatilhos: o que vira aviso
-- ------------------------------------------------------------------

-- Pedidos: "combinar com o vendedor" novo (precisa de contato) e pedido pago (separar)
create or replace function staff_push_orders() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_who text := coalesce(nullif(split_part(new.customer->>'name', ' ', 1), ''), 'Cliente');
begin
  if new.channel <> 'site' then return new; end if;

  if tg_op = 'INSERT' and new.payment_method = 'seller_direct' then
    perform notify_staff('orders', '💬 Novo pedido para combinar #' || new.number,
      v_who || ' · ' || brl_text(new.total_cents) || ' · chame no WhatsApp para combinar o pagamento',
      '/admin/pedidos/' || new.id);
  elsif tg_op = 'UPDATE' and new.status = 'paid' and old.status is distinct from 'paid' then
    perform notify_staff('orders', '💰 Pedido pago #' || new.number,
      v_who || ' · ' || brl_text(new.total_cents) || ' · ' ||
        case when new.delivery = 'pickup' then 'retirada na loja' else 'entrega' end || ' · pode separar',
      '/admin/pedidos/' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists orders_staff_push on orders;
create trigger orders_staff_push after insert or update of status on orders
  for each row execute function staff_push_orders();

-- Pagamento que precisa de atenção (caiu depois de expirar / valor diferente)
create or replace function staff_push_payment_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_number int;
begin
  if new.action not in ('payment.after_expiry', 'payment.amount_mismatch') or new.entity <> 'orders' then return new; end if;
  select number into v_number from orders where id::text = new.entity_id;
  perform notify_staff('orders', '⚠️ Pagamento precisa de atenção #' || coalesce(v_number::text, '?'),
    case new.action
      when 'payment.after_expiry' then 'O pagamento caiu depois que o pedido expirou. Decida: refazer o pedido ou estornar.'
      else 'O valor pago é diferente do total do pedido. Confira no Mercado Pago.' end,
    '/admin/pedidos/' || new.entity_id);
  return new;
end $$;
drop trigger if exists audit_log_staff_push on audit_log;
create trigger audit_log_staff_push after insert on audit_log
  for each row execute function staff_push_payment_alert();

-- Suporte: chamado novo
create or replace function staff_push_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notify_staff('support', '🛠️ Novo chamado #' || new.number,
    coalesce(nullif(split_part(new.name, ' ', 1), ''), 'Cliente') || ' · ' ||
      case new.type::text when 'maintenance' then 'manutenção' when 'warranty' then 'garantia' when 'question' then 'dúvida' else 'outro assunto' end ||
      ' · ' || new.description,
    '/admin/suporte/' || new.id);
  return new;
end $$;
drop trigger if exists support_tickets_staff_push on support_tickets;
create trigger support_tickets_staff_push after insert on support_tickets
  for each row execute function staff_push_ticket();

-- Suporte: cliente respondeu (ignora a mensagem que nasce junto com o chamado)
create or replace function staff_push_ticket_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare t support_tickets;
begin
  if new.author <> 'customer' then return new; end if;
  select * into t from support_tickets where id = new.ticket_id;
  if t.id is null or t.created_at > now() - interval '15 seconds' then return new; end if;
  perform notify_staff('support', '💬 Cliente respondeu o chamado #' || t.number,
    coalesce(nullif(left(new.body, 140), ''), '📷 Enviou foto(s)'),
    '/admin/suporte/' || t.id);
  return new;
end $$;
drop trigger if exists support_messages_staff_push on support_messages;
create trigger support_messages_staff_push after insert on support_messages
  for each row execute function staff_push_ticket_reply();

-- Liberação de venda: cliente fora da área pediu entrega
create or replace function staff_push_release() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_sub int; v_name text;
begin
  select coalesce(sum((i->>'unit_price_cents')::int * (i->>'quantity')::int), 0) into v_sub from jsonb_array_elements(new.items) i;
  select split_part(full_name, ' ', 1) into v_name from profiles where id = new.user_id;
  perform notify_staff('releases', '📍 Entrega fora da área',
    coalesce(nullif(v_name, ''), 'Cliente') || ' · ' || coalesce(new.city || coalesce('/' || new.state, ''), 'CEP ' || new.cep) || ' · ' || brl_text(v_sub) || ' · responda pelo WhatsApp',
    '/admin/liberacoes');
  return new;
end $$;
drop trigger if exists sale_release_requests_staff_push on sale_release_requests;
create trigger sale_release_requests_staff_push after insert on sale_release_requests
  for each row execute function staff_push_release();

-- Estoque: esgotou / chegou no mínimo (disponível = físico − reservado)
create or replace function staff_push_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old int := old.stock - old.reserved;
  v_new int := new.stock - new.reserved;
  v_min int := coalesce(new.min_stock, 0);
  p products;
  v_label text;
begin
  if new.active is false or v_new >= v_old then return new; end if;
  select * into p from products where id = new.product_id;
  if p.id is null or p.active is false then return new; end if;
  v_label := p.name || case when new.name <> 'Padrão' then ' (' || new.name || ')' else '' end;

  if v_old > 0 and v_new <= 0 then
    perform notify_staff('inventory', '🚫 Esgotou: ' || v_label,
      case when new.reserved > 0 then 'Sem unidade disponível (' || new.reserved || ' reservada(s) em pedidos aguardando pagamento).'
           else 'Sem unidade disponível. Registre a entrada quando chegar.' end,
      '/admin/estoque?variante=' || new.id || '#formulario');
  elsif v_min > 0 and v_old > v_min and v_new <= v_min then
    perform notify_staff('inventory', '📉 Estoque baixo: ' || v_label,
      'Restam ' || v_new || ' disponível(is). Mínimo configurado: ' || v_min || '.',
      '/admin/estoque?variante=' || new.id || '#formulario');
  end if;
  return new;
end $$;
drop trigger if exists product_variants_staff_push on product_variants;
create trigger product_variants_staff_push after update of stock, reserved on product_variants
  for each row execute function staff_push_stock();
