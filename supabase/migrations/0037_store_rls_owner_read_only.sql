-- 0037: MULTILOJA · ajuste da 0036. A exceção "próprios pedidos" vale só para LER.
--
-- Na 0036, quem é da equipe e também compra na loja podia ler E alterar os próprios pedidos de qualquer loja.
-- Ler é certo (é o "Meus pedidos" dele como cliente). Alterar não: pela API, alguém da equipe poderia mudar o
-- status de uma compra própria feita em outra loja. Agora, para quem é da equipe:
--   - ler (select): as lojas da pessoa OU os próprios pedidos;
--   - inserir, alterar e apagar: só nas lojas da pessoa (uma política restritiva para cada operação).
-- Clientes comuns não são afetados (não alteram pedido direto; tudo passa pelas funções do banco).

-- ------------------------------------------------------------------
-- Pedidos
-- ------------------------------------------------------------------
drop policy if exists orders_store_scope on orders;
drop policy if exists orders_store_read on orders;
drop policy if exists orders_store_ins on orders;
drop policy if exists orders_store_upd on orders;
drop policy if exists orders_store_del on orders;

create policy orders_store_read on orders as restrictive for select
  using (not is_staff() or user_id = auth.uid() or can_store(store_id));
create policy orders_store_ins on orders as restrictive for insert
  with check (not is_staff() or can_store(store_id));
create policy orders_store_upd on orders as restrictive for update
  using (not is_staff() or can_store(store_id))
  with check (not is_staff() or can_store(store_id));
create policy orders_store_del on orders as restrictive for delete
  using (not is_staff() or can_store(store_id));

-- ------------------------------------------------------------------
-- Itens do pedido
-- ------------------------------------------------------------------
drop policy if exists order_items_store_scope on order_items;
drop policy if exists order_items_store_read on order_items;
drop policy if exists order_items_store_ins on order_items;
drop policy if exists order_items_store_upd on order_items;
drop policy if exists order_items_store_del on order_items;

create policy order_items_store_read on order_items as restrictive for select
  using (not is_staff() or exists (
    select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or can_store(o.store_id))));
create policy order_items_store_ins on order_items as restrictive for insert
  with check (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)));
create policy order_items_store_upd on order_items as restrictive for update
  using (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)))
  with check (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)));
create policy order_items_store_del on order_items as restrictive for delete
  using (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)));

-- ------------------------------------------------------------------
-- Pagamentos
-- ------------------------------------------------------------------
drop policy if exists payments_store_scope on payments;
drop policy if exists payments_store_read on payments;
drop policy if exists payments_store_ins on payments;
drop policy if exists payments_store_upd on payments;
drop policy if exists payments_store_del on payments;

create policy payments_store_read on payments as restrictive for select
  using (not is_staff() or exists (
    select 1 from orders o where o.id = order_id and (o.user_id = auth.uid() or can_store(o.store_id))));
create policy payments_store_ins on payments as restrictive for insert
  with check (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)));
create policy payments_store_upd on payments as restrictive for update
  using (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)))
  with check (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)));
create policy payments_store_del on payments as restrictive for delete
  using (not is_staff() or exists (select 1 from orders o where o.id = order_id and can_store(o.store_id)));
