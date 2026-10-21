-- 0006_rls.sql — políticas RLS e storage
-- Padrão: tudo com RLS ligado; leitura pública só do catálogo ativo;
-- cliente vê só o que é dele; equipe passa por has_permission(módulo, ação).

alter table profiles enable row level security;
alter table roles enable row level security;
alter table role_permissions enable row level security;
alter table staff_users enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table product_variants enable row level security;
alter table product_images enable row level security;
alter table inventory_movements enable row level security;
alter table service_areas enable row level security;
alter table coupons enable row level security;
alter table carts enable row level security;
alter table cart_items enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
alter table payment_events enable row level security;
alter table coupon_redemptions enable row level security;
alter table sale_release_requests enable row level security;
alter table sale_release_tokens enable row level security;
alter table stock_alerts enable row level security;
alter table newsletter_subscribers enable row level security;
alter table support_tickets enable row level security;
alter table banners enable row level security;
alter table featured_products enable row level security;
alter table audit_log enable row level security;

-- PERFIL
create policy profile_self on profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy profile_staff on profiles for select using (has_permission('customers','read'));

-- CARGOS (só superadmin escreve; equipe lê)
create policy roles_read on roles for select using (is_staff());
create policy roles_write on roles for all using (is_superadmin()) with check (is_superadmin());
create policy perms_read on role_permissions for select using (is_staff());
create policy perms_write on role_permissions for all using (is_superadmin()) with check (is_superadmin());
create policy staff_read on staff_users for select using (is_staff());
create policy staff_write on staff_users for all using (has_permission('staff','write')) with check (has_permission('staff','write'));

-- CATÁLOGO: público lê ativo, equipe escreve
create policy categories_public on categories for select using (active or has_permission('products','read'));
create policy categories_staff on categories for all using (has_permission('products','write')) with check (has_permission('products','write'));
create policy products_public on products for select using (active or has_permission('products','read'));
create policy products_staff on products for all using (has_permission('products','write')) with check (has_permission('products','write'));
create policy variants_public on product_variants for select using (active or has_permission('products','read'));
create policy variants_staff on product_variants for all using (has_permission('products','write')) with check (has_permission('products','write'));
create policy images_public on product_images for select using (true);
create policy images_staff on product_images for all using (has_permission('products','write')) with check (has_permission('products','write'));
create policy inventory_staff_read on inventory_movements for select using (has_permission('inventory','read'));
create policy inventory_staff_write on inventory_movements for insert with check (has_permission('inventory','write'));

-- ÁREAS E CUPONS: público pode consultar (checkout), equipe escreve
create policy areas_public on service_areas for select using (active or has_permission('areas','read'));
create policy areas_staff on service_areas for all using (has_permission('areas','write')) with check (has_permission('areas','write'));
create policy coupons_staff on coupons for all using (has_permission('coupons','read')) with check (has_permission('coupons','write'));
-- validação de cupom pelo cliente acontece dentro de create_order (security definer), sem select direto

-- CARRINHO: dono (logado) — carrinho anônimo é manipulado pelo servidor com a service role
create policy cart_owner on carts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cart_items_owner on cart_items for all
  using (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from carts c where c.id = cart_id and c.user_id = auth.uid()));

-- PEDIDOS: cliente lê os seus; criação só via create_order; equipe lê/atualiza status
create policy orders_owner on orders for select using (user_id = auth.uid());
create policy orders_staff_read on orders for select using (has_permission('orders','read'));
create policy orders_staff_update on orders for update using (has_permission('orders','write')) with check (has_permission('orders','write'));
create policy items_owner on order_items for select using (exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy items_staff on order_items for select using (has_permission('orders','read'));
create policy payments_owner on payments for select using (exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy payments_staff on payments for all using (has_permission('orders','write')) with check (has_permission('orders','write'));
-- payment_events: só service role (nenhuma policy = ninguém via API)
create policy redemptions_staff on coupon_redemptions for select using (has_permission('coupons','read'));

-- LIBERAÇÃO DE VENDA
create policy release_owner on sale_release_requests for select using (user_id = auth.uid());
create policy release_owner_insert on sale_release_requests for insert with check (user_id = auth.uid());
create policy release_staff on sale_release_requests for all using (has_permission('releases','read')) with check (has_permission('releases','write'));
create policy tokens_staff on sale_release_tokens for all using (has_permission('releases','write')) with check (has_permission('releases','write'));
-- o cliente não lê tokens: o link chega por e-mail e é validado em create_order

-- AVISE-ME, NEWSLETTER, SUPORTE
create policy alerts_insert on stock_alerts for insert with check (true);
create policy alerts_owner on stock_alerts for select using (user_id = auth.uid());
create policy alerts_staff on stock_alerts for select using (has_permission('newsletter','read'));
create policy news_insert on newsletter_subscribers for insert with check (true);
create policy news_staff on newsletter_subscribers for select using (has_permission('newsletter','read'));
create policy tickets_insert on support_tickets for insert with check (user_id is null or user_id = auth.uid());
create policy tickets_owner on support_tickets for select using (user_id = auth.uid());
create policy tickets_staff on support_tickets for all using (has_permission('support','read')) with check (has_permission('support','write'));

-- HOME
create policy banners_public on banners for select using (active or has_permission('content','read'));
create policy banners_staff on banners for all using (has_permission('content','write')) with check (has_permission('content','write'));
create policy featured_public on featured_products for select using (true);
create policy featured_staff on featured_products for all using (has_permission('content','write')) with check (has_permission('content','write'));

-- AUDITORIA: só superadmin lê; inserts vêm das Edge Functions (service role)
create policy audit_read on audit_log for select using (is_superadmin());

-- STORAGE
insert into storage.buckets (id, name, public) values
  ('products','products', true), ('banners','banners', true), ('support','support', false);

create policy products_img_read on storage.objects for select using (bucket_id in ('products','banners'));
create policy products_img_write on storage.objects for all
  using (bucket_id in ('products','banners') and has_permission('products','write'))
  with check (bucket_id in ('products','banners') and has_permission('products','write'));
create policy support_upload on storage.objects for insert
  with check (bucket_id = 'support' and (storage.foldername(name))[1] = auth.uid()::text);
create policy support_read on storage.objects for select
  using (bucket_id = 'support' and ((storage.foldername(name))[1] = auth.uid()::text or has_permission('support','read')));
