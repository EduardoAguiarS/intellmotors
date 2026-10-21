-- 0003_commerce.sql — áreas atendidas, carrinho, pedidos, pagamentos e cupons
create table service_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null,                 -- ex.: 'Centro', 'Zona Norte'
  cep_start text not null check (cep_start ~ '^[0-9]{8}$'),
  cep_end text not null check (cep_end ~ '^[0-9]{8}$'),
  delivery_fee_cents int not null default 0,
  active boolean default true,
  check (cep_start <= cep_end)
);

-- CEP exato = cep_start = cep_end
create or replace function find_service_area(p_cep text)
returns service_areas language sql stable as $$
  select * from service_areas
  where active and regexp_replace(p_cep, '\D', '', 'g') between cep_start and cep_end
  order by (cep_end::bigint - cep_start::bigint) asc   -- faixa mais específica primeiro
  limit 1
$$;

create table coupons (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,                 -- armazenar em maiúsculas
  kind coupon_kind not null,
  value int not null check (value > 0),      -- percent: 1..100 ; fixed: centavos
  min_subtotal_cents int default 0,
  max_uses int,                              -- null = ilimitado
  max_uses_per_user int default 1,
  starts_at timestamptz default now(),
  ends_at timestamptz,
  active boolean default true,
  created_at timestamptz default now(),
  check (kind <> 'percent' or value <= 100)
);

create table carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  session_id text,                           -- carrinho anônimo (cookie)
  coupon_id uuid references coupons(id),
  updated_at timestamptz default now(),
  check (user_id is not null or session_id is not null)
);
create unique index carts_user on carts (user_id) where user_id is not null;
create unique index carts_session on carts (session_id) where session_id is not null;

create table cart_items (
  cart_id uuid references carts(id) on delete cascade,
  variant_id uuid references product_variants(id) on delete cascade,
  quantity int not null check (quantity > 0),
  primary key (cart_id, variant_id)
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  number serial unique,                      -- número amigável (#1042)
  user_id uuid not null references auth.users(id),
  status order_status not null default 'awaiting_payment',
  delivery delivery_method not null,
  service_area_id uuid references service_areas(id),
  address jsonb not null,                    -- snapshot do endereço no momento da compra
  customer jsonb not null,                   -- snapshot: nome, cpf, whatsapp
  subtotal_cents int not null,
  discount_cents int not null default 0,
  delivery_fee_cents int not null default 0,
  total_cents int not null check (total_cents >= 0),
  coupon_id uuid references coupons(id),
  release_token_id uuid,                     -- fk após criar sale_release_tokens
  reserved_until timestamptz,                -- expira a reserva de estoque
  paid_at timestamptz,
  note text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index on orders (user_id, created_at desc);
create index on orders (status);
create trigger orders_updated before update on orders for each row execute function set_updated_at();

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  variant_id uuid not null references product_variants(id),
  product_name text not null,                -- snapshot
  variant_name text not null,
  unit_price_cents int not null,
  quantity int not null check (quantity > 0)
);

alter table inventory_movements add foreign key (order_id) references orders(id);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  method payment_method not null,
  status payment_status not null default 'pending',
  amount_cents int not null,
  installments int default 1,
  provider_payment_id text unique,           -- id do Mercado Pago
  provider_data jsonb,                       -- resposta bruta (qr code pix, etc.)
  confirmed_by uuid references auth.users(id), -- quando seller_direct
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger payments_updated before update on payments for each row execute function set_updated_at();

-- cada notificação do webhook é gravada uma vez: idempotência
create table payment_events (
  provider_event_id text primary key,
  payment_id uuid references payments(id),
  payload jsonb not null,
  received_at timestamptz default now()
);

create table coupon_redemptions (
  coupon_id uuid references coupons(id),
  order_id uuid references orders(id) on delete cascade,
  user_id uuid references auth.users(id),
  created_at timestamptz default now(),
  primary key (coupon_id, order_id)
);
