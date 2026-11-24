-- 0058: PEÇAS E COMPOSIÇÃO DO KIT (ROADMAP B2, parte 1, decidido em 24/11/2026).
-- - Categoria com "aparece no site" (site_visible). As peças (placas, inversores, cabos, estruturas…) ficam em categorias
--   fora do site: quem não é da equipe não enxerga esses produtos, as variações nem as fotos (nem por link direto, nem na
--   busca, nem na sacola). A equipe (products/read) continua vendo tudo no painel.
-- - kit_items: do que o kit é feito (peça, quantidade e unidade). A ficha do kit (kWp, placas, área…) é calculada pelo
--   painel a partir das peças (src/lib/kit.ts) e gravada em products.specs do kit.

alter table categories add column if not exists site_visible boolean not null default true;
comment on column categories.site_visible is 'Aparece no site? false = categoria só do painel (ex.: peças solares que montam os kits).';

-- o produto é de uma categoria fora do site? (security definer: a resposta não depende de quem pergunta)
create or replace function product_hidden(p_product uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select not c.site_visible from products p join categories c on c.id = p.category_id where p.id = p_product),
    false
  );
$$;

-- leitura pública: além de ativo, o produto (e a categoria) precisa aparecer no site
drop policy if exists categories_public on categories;
create policy categories_public on categories for select
  using ((active and site_visible) or has_permission('products', 'read'));

drop policy if exists products_public on products;
create policy products_public on products for select
  using ((active and not product_hidden(id)) or has_permission('products', 'read'));

drop policy if exists variants_public on product_variants;
create policy variants_public on product_variants for select
  using ((active and not product_hidden(product_id)) or has_permission('products', 'read'));

drop policy if exists images_public on product_images;
create policy images_public on product_images for select
  using (not product_hidden(product_id) or has_permission('products', 'read'));

-- composição do kit
create table if not exists kit_items (
  kit_id uuid not null references products(id) on delete cascade,
  part_id uuid not null references products(id) on delete restrict,
  quantity numeric(10, 2) not null check (quantity > 0 and quantity <= 10000),
  unit text not null default 'un' check (unit in ('un', 'm', 'par', 'kit')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  primary key (kit_id, part_id),
  constraint kit_items_self_ck check (kit_id <> part_id)
);
create index if not exists kit_items_part_idx on kit_items (part_id);
comment on table kit_items is 'Do que o kit é feito: peça (produto de categoria fora do site), quantidade e unidade (un, m, par, kit).';

alter table kit_items enable row level security;
drop policy if exists kit_items_public on kit_items;
create policy kit_items_public on kit_items for select
  using (
    (exists (select 1 from products p where p.id = kit_id and p.active) and not product_hidden(kit_id))
    or has_permission('products', 'read')
  );
drop policy if exists kit_items_staff on kit_items;
create policy kit_items_staff on kit_items for all
  using (has_permission('products', 'write')) with check (has_permission('products', 'write'));

-- categoria das peças solares (fora do site)
insert into categories (name, slug, icon, area, site_visible, active, sort_order, description)
values ('Peças solares', 'pecas-solares', '🔩', 'solar', false, true, 900,
        'Placas, inversores, cabos, estruturas e proteções que montam os kits. Não aparece no site.')
on conflict (slug) do nothing;
