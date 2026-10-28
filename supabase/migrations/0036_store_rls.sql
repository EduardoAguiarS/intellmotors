-- 0036: MULTILOJA · etapa 3d-1. Regra no banco: a equipe só vê e mexe nas lojas dela.
--
-- Como funciona: políticas RESTRITIVAS (as restrictive). Elas não substituem as regras que já existem; são uma
-- condição A MAIS, que precisa valer junto com as outras. Assim nenhuma regra antiga (do cliente ou da equipe)
-- é apagada ou reescrita.
--
-- A condição extra: "se quem consulta é da equipe, a loja do registro precisa ser uma das dele" (can_store,
-- criada na 0030: superadmin e quem tem "todas as lojas" passam sempre).
--   - Cliente comum (não é equipe): não muda nada.
--   - Pessoa da equipe que também compra na loja: continua vendo os PRÓPRIOS pedidos, chamados e liberações.
--   - Funções do banco (checkout, pagamento, reconciliação) e o servidor com a chave de serviço não passam por
--     RLS; as ações do painel que usam a chave de serviço conferem a loja no código (src/lib/admin-store.ts).

-- ------------------------------------------------------------------
-- Pedidos, itens e pagamentos
-- ------------------------------------------------------------------
drop policy if exists orders_store_scope on orders;
create policy orders_store_scope on orders as restrictive for all
  using (not is_staff() or user_id = auth.uid() or can_store(store_id))
  with check (not is_staff() or user_id = auth.uid() or can_store(store_id));

drop policy if exists order_items_store_scope on order_items;
create policy order_items_store_scope on order_items as restrictive for all
  using (not is_staff() or exists (
    select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or can_store(o.store_id))))
  with check (not is_staff() or exists (
    select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or can_store(o.store_id))));

drop policy if exists payments_store_scope on payments;
create policy payments_store_scope on payments as restrictive for all
  using (not is_staff() or exists (
    select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or can_store(o.store_id))))
  with check (not is_staff() or exists (
    select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or can_store(o.store_id))));

-- ------------------------------------------------------------------
-- Suporte: chamados e conversa
-- ------------------------------------------------------------------
drop policy if exists support_tickets_store_scope on support_tickets;
create policy support_tickets_store_scope on support_tickets as restrictive for all
  using (not is_staff() or user_id = auth.uid() or can_store(store_id))
  with check (not is_staff() or user_id = auth.uid() or can_store(store_id));

drop policy if exists support_messages_store_scope on support_messages;
create policy support_messages_store_scope on support_messages as restrictive for all
  using (not is_staff() or exists (
    select 1 from support_tickets t where t.id = ticket_id and (t.user_id = auth.uid() or can_store(t.store_id))))
  with check (not is_staff() or exists (
    select 1 from support_tickets t where t.id = ticket_id and (t.user_id = auth.uid() or can_store(t.store_id))));

-- ------------------------------------------------------------------
-- Liberação de vendas e links de liberação
-- ------------------------------------------------------------------
drop policy if exists release_requests_store_scope on sale_release_requests;
create policy release_requests_store_scope on sale_release_requests as restrictive for all
  using (not is_staff() or user_id = auth.uid() or can_store(store_id))
  with check (not is_staff() or user_id = auth.uid() or can_store(store_id));

drop policy if exists release_tokens_store_scope on sale_release_tokens;
create policy release_tokens_store_scope on sale_release_tokens as restrictive for all
  using (not is_staff() or exists (
    select 1 from sale_release_requests r where r.id = request_id and can_store(r.store_id)))
  with check (not is_staff() or exists (
    select 1 from sale_release_requests r where r.id = request_id and can_store(r.store_id)));

-- ------------------------------------------------------------------
-- Estoque (movimentações): só da equipe, só das lojas dela
-- ------------------------------------------------------------------
drop policy if exists inventory_store_scope on inventory_movements;
create policy inventory_store_scope on inventory_movements as restrictive for all
  using (not is_staff() or can_store(store_id))
  with check (not is_staff() or can_store(store_id));

-- ------------------------------------------------------------------
-- Áreas de entrega: o site continua lendo as áreas ativas (checkout); a equipe só altera as das lojas dela
-- ------------------------------------------------------------------
drop policy if exists areas_store_scope_ins on service_areas;
drop policy if exists areas_store_scope_upd on service_areas;
drop policy if exists areas_store_scope_del on service_areas;
create policy areas_store_scope_ins on service_areas as restrictive for insert
  with check (can_store(store_id));
create policy areas_store_scope_upd on service_areas as restrictive for update
  using (can_store(store_id)) with check (can_store(store_id));
create policy areas_store_scope_del on service_areas as restrictive for delete
  using (can_store(store_id));

-- ------------------------------------------------------------------
-- Avise-me: a equipe vê os pedidos de aviso das lojas dela
-- ------------------------------------------------------------------
drop policy if exists alerts_store_scope on stock_alerts;
create policy alerts_store_scope on stock_alerts as restrictive for select
  using (not is_staff() or user_id = auth.uid() or can_store(store_id));
