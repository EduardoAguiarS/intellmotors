-- 0004_engagement.sql — liberação de venda, avise-me, newsletter, suporte, home
create table sale_release_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  cep text not null,
  city text, state char(2),
  items jsonb not null,            -- [{variant_id, quantity, name, unit_price_cents}]
  status release_status not null default 'pending',
  admin_note text,
  decided_by uuid references auth.users(id),
  decided_at timestamptz,
  created_at timestamptz default now()
);
create index on sale_release_requests (status, created_at desc);

create table sale_release_tokens (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references sale_release_requests(id),
  token text unique not null default encode(extensions.gen_random_bytes(24), 'hex'),
  delivery_fee_cents int not null default 0,   -- admin define o frete para esse caso
  expires_at timestamptz not null default now() + interval '48 hours',
  used_at timestamptz,
  created_at timestamptz default now()
);
alter table orders add foreign key (release_token_id) references sale_release_tokens(id);

create table stock_alerts (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants(id) on delete cascade,
  email text not null,
  user_id uuid references auth.users(id),
  notified_at timestamptz,
  created_at timestamptz default now(),
  unique (variant_id, email)
);

create table newsletter_subscribers (
  email text primary key,
  user_id uuid references auth.users(id),
  unsubscribe_token text unique not null default encode(extensions.gen_random_bytes(16), 'hex'),
  active boolean default true,
  created_at timestamptz default now()
);

create table support_tickets (
  id uuid primary key default gen_random_uuid(),
  number serial unique,
  user_id uuid references auth.users(id),
  name text, whatsapp text, email text,     -- para quem não está logado
  type ticket_type not null,
  order_id uuid references orders(id),
  description text not null,
  attachments text[] default '{}',          -- paths no bucket 'support'
  status ticket_status not null default 'open',
  assigned_to uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger tickets_updated before update on support_tickets for each row execute function set_updated_at();

create table banners (
  id uuid primary key default gen_random_uuid(),
  title text,
  subtitle text,
  image_path text not null,                 -- bucket 'banners'
  link text,
  sort_order int default 0,
  active boolean default true
);

create table featured_products (
  product_id uuid primary key references products(id) on delete cascade,
  sort_order int default 0
);
