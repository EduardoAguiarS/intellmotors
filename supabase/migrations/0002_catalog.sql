-- 0002_catalog.sql — catálogo, estoque e movimentações
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  sort_order int default 0,
  active boolean default true
);

create table products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references categories(id),
  name text not null,
  slug text unique not null,
  brand text,
  description text,              -- markdown
  specs jsonb default '{}',      -- potência (W), autonomia (km), velocidade (km/h), peso…
  active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger products_updated before update on products for each row execute function set_updated_at();

-- preço e estoque ficam na variação; produto sem variação visível tem uma variação "padrão"
create table product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  name text not null default 'Padrão',   -- ex.: cor, voltagem
  sku text unique,
  price_cents int not null check (price_cents >= 0),
  promo_price_cents int check (promo_price_cents is null or promo_price_cents < price_cents),
  stock int not null default 0 check (stock >= 0),       -- saldo físico
  reserved int not null default 0 check (reserved >= 0), -- reservado por pedidos aguardando pagamento
  min_stock int default 1,
  active boolean default true,
  check (reserved <= stock)
);
create index on product_variants (product_id);

create table product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  variant_id uuid references product_variants(id) on delete set null,
  storage_path text not null,    -- bucket 'products'
  alt text,
  sort_order int default 0
);

create table inventory_movements (
  id bigserial primary key,
  variant_id uuid not null references product_variants(id),
  quantity int not null,         -- positivo entra, negativo sai
  reason movement_reason not null,
  order_id uuid,                 -- fk adicionada após criar orders
  note text,
  actor uuid references auth.users(id),
  created_at timestamptz default now()
);
create index on inventory_movements (variant_id, created_at desc);

-- view usada pela loja: disponível = stock - reserved
create view product_availability as
  select v.id as variant_id, v.product_id, v.stock - v.reserved as available
  from product_variants v;
