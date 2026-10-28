-- 0041: MULTILOJA · etapa 3d-4. Avisos (push) da equipe por loja.
--
-- Antes: todo aviso ia para toda a equipe com permissão naquela área, de qualquer loja. Um pedido pago na
-- Bataguassu avisava também quem é só de Presidente Venceslau.
-- Agora cada aviso grava a loja de onde veio (staff_notifications.store_id, criado na 0030):
--   pedido pago / para combinar / pagamento com problema → loja do pedido
--   chamado novo / cliente respondeu                     → loja do chamado
--   entrega fora da área                                 → loja do pedido de liberação
--   esgotou / estoque baixo                              → loja principal (o número da variação é o dela, 0038;
--                                                          na etapa 4 o aviso de estoque passa a ser por loja)
-- O site (/api/push/dispatch) só envia para quem trabalha naquela loja (superadmin e "todas as lojas" recebem
-- tudo), e o histórico da tela Notificações segue a mesma regra no banco.
-- Aviso sem loja (store_id vazio) = aviso da rede: vai para todos com permissão na área.
--
-- A lógica e a proteção de cada aviso (nunca derrubar a operação principal, 0029) continuam iguais.

-- ------------------------------------------------------------------
-- notify_staff passa a receber a loja
-- ------------------------------------------------------------------
drop function if exists notify_staff(text, text, text, text);

create or replace function notify_staff(p_topic text, p_title text, p_body text, p_url text, p_store uuid default null)
returns void language sql security definer set search_path = public as $$
  insert into staff_notifications (topic, title, body, url, store_id)
  values (p_topic, p_title, left(p_body, 180), coalesce(p_url, '/admin'), p_store);
$$;
revoke execute on function notify_staff(text, text, text, text, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------
-- Histórico no painel: só os avisos das lojas da pessoa (ou da rede)
-- (política restritiva: soma-se à regra de área do cargo da 0028)
-- ------------------------------------------------------------------
drop policy if exists staff_notifications_store on staff_notifications;
create policy staff_notifications_store on staff_notifications as restrictive for select
  using (store_id is null or can_store(store_id));

-- ------------------------------------------------------------------
-- Pedidos
-- ------------------------------------------------------------------
create or replace function staff_push_orders() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_who text;
begin
  begin
    if new.channel <> 'site' then return new; end if;
    v_who := coalesce(nullif(split_part(new.customer->>'name', ' ', 1), ''), 'Cliente');

    if tg_op = 'INSERT' and new.payment_method = 'seller_direct' then
      perform notify_staff('orders', '💬 Novo pedido para combinar #' || new.number,
        v_who || ' · ' || brl_text(new.total_cents) || ' · chame no WhatsApp para combinar o pagamento',
        '/admin/pedidos/' || new.id, new.store_id);
    elsif tg_op = 'UPDATE' and new.status = 'paid' and old.status is distinct from 'paid' then
      perform notify_staff('orders', '💰 Pedido pago #' || new.number,
        v_who || ' · ' || brl_text(new.total_cents) || ' · ' ||
          case when new.delivery = 'pickup' then 'retirada na loja' else 'entrega' end || ' · pode separar',
        '/admin/pedidos/' || new.id, new.store_id);
    end if;
  exception when others then
    raise warning 'push da equipe (pedido %): %', new.number, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Pagamento que precisa de atenção
-- ------------------------------------------------------------------
create or replace function staff_push_payment_alert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_number int; v_store uuid;
begin
  begin
    if new.action not in ('payment.after_expiry', 'payment.amount_mismatch') or new.entity is distinct from 'orders' then return new; end if;
    select number, store_id into v_number, v_store from orders where id::text = new.entity_id;
    perform notify_staff('orders', '⚠️ Pagamento precisa de atenção #' || coalesce(v_number::text, '?'),
      case new.action
        when 'payment.after_expiry' then 'O pagamento caiu depois que o pedido expirou. Decida: refazer o pedido ou estornar.'
        else 'O valor pago é diferente do total do pedido. Confira no Mercado Pago.' end,
      '/admin/pedidos/' || new.entity_id, v_store);
  exception when others then
    raise warning 'push da equipe (auditoria %): %', new.action, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Suporte: chamado novo
-- ------------------------------------------------------------------
create or replace function staff_push_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform notify_staff('support', '🛠️ Novo chamado #' || new.number,
      coalesce(nullif(split_part(coalesce(new.name, ''), ' ', 1), ''), 'Cliente') || ' · ' ||
        case new.type::text when 'maintenance' then 'manutenção' when 'warranty' then 'garantia' when 'question' then 'dúvida' else 'outro assunto' end ||
        ' · ' || coalesce(new.description, ''),
      '/admin/suporte/' || new.id, new.store_id);
  exception when others then
    raise warning 'push da equipe (chamado %): %', new.number, sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Suporte: cliente respondeu
-- ------------------------------------------------------------------
create or replace function staff_push_ticket_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare t support_tickets;
begin
  begin
    if new.author <> 'customer' then return new; end if;
    select * into t from support_tickets where id = new.ticket_id;
    if t.id is null or t.created_at > now() - interval '15 seconds' then return new; end if;
    perform notify_staff('support', '💬 Cliente respondeu o chamado #' || t.number,
      coalesce(nullif(left(new.body, 140), ''), '📷 Enviou foto(s)'),
      '/admin/suporte/' || t.id, t.store_id);
  exception when others then
    raise warning 'push da equipe (resposta de chamado): %', sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Liberação de venda
-- ------------------------------------------------------------------
create or replace function staff_push_release() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_sub int; v_name text;
begin
  begin
    select coalesce(sum((i->>'unit_price_cents')::int * (i->>'quantity')::int), 0) into v_sub from jsonb_array_elements(new.items) i;
    select split_part(full_name, ' ', 1) into v_name from profiles where id = new.user_id;
    perform notify_staff('releases', '📍 Entrega fora da área',
      coalesce(nullif(v_name, ''), 'Cliente') || ' · ' || coalesce(new.city || coalesce('/' || new.state, ''), 'CEP ' || new.cep) || ' · ' || brl_text(v_sub) || ' · responda pelo WhatsApp',
      '/admin/liberacoes', new.store_id);
  exception when others then
    raise warning 'push da equipe (liberação): %', sqlerrm;
  end;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Estoque: esgotou / chegou no mínimo (por enquanto, da loja principal: é ela que vende pelo site)
-- ------------------------------------------------------------------
create or replace function staff_push_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old int := old.stock - old.reserved;
  v_new int := new.stock - new.reserved;
  v_min int := coalesce(new.min_stock, 0);
  p products;
  v_label text;
begin
  begin
    if new.active is false or v_new >= v_old then return new; end if;
    select * into p from products where id = new.product_id;
    if p.id is null or p.active is false then return new; end if;
    v_label := p.name || case when new.name <> 'Padrão' then ' (' || new.name || ')' else '' end;

    if v_old > 0 and v_new <= 0 then
      perform notify_staff('inventory', '🚫 Esgotou: ' || v_label,
        case when new.reserved > 0 then 'Sem unidade disponível (' || new.reserved || ' reservada(s) em pedidos aguardando pagamento).'
             else 'Sem unidade disponível. Registre a entrada quando chegar.' end,
        '/admin/estoque?variante=' || new.id || '#formulario', default_store_id());
    elsif v_min > 0 and v_old > v_min and v_new <= v_min then
      perform notify_staff('inventory', '📉 Estoque baixo: ' || v_label,
        'Restam ' || v_new || ' disponível(is). Mínimo configurado: ' || v_min || '.',
        '/admin/estoque?variante=' || new.id || '#formulario', default_store_id());
    end if;
  exception when others then
    raise warning 'push da equipe (estoque): %', sqlerrm;
  end;
  return new;
end $$;
