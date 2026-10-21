-- 0008_payment_rules.sql
-- Regras de pagamento configuráveis: padrão da loja (store_settings) + exceção por produto.

create table store_settings (
  id smallint primary key default 1 check (id = 1),           -- linha única
  pix_discount_pct numeric(5,2) not null default 5 check (pix_discount_pct between 0 and 50),
  max_installments int not null default 12 check (max_installments between 1 and 24),
  interest_free_installments int not null default 12 check (interest_free_installments between 1 and 24),
  min_installment_cents int not null default 5000 check (min_installment_cents >= 0),  -- parcela mínima
  pix_stacks_with_coupon boolean not null default true,       -- Pix aplica depois do cupom
  reserve_minutes int not null default 30 check (reserve_minutes between 5 and 1440),
  seller_direct_hours int not null default 24 check (seller_direct_hours between 1 and 168),
  release_link_hours int not null default 48 check (release_link_hours between 1 and 336),
  updated_at timestamptz default now(),
  updated_by uuid references auth.users(id),
  check (interest_free_installments <= max_installments)
);
insert into store_settings (id) values (1);
create trigger settings_updated before update on store_settings for each row execute function set_updated_at();

alter table store_settings enable row level security;
create policy settings_public on store_settings for select using (true);   -- a vitrine precisa ler
create policy settings_staff on store_settings for update
  using (has_permission('settings','write')) with check (has_permission('settings','write'));

-- Exceções por produto. NULL = usa o padrão da loja.
alter table products
  add column pix_discount_pct numeric(5,2) check (pix_discount_pct between 0 and 50),
  add column max_installments int check (max_installments between 1 and 24),
  add column interest_free_installments int check (interest_free_installments between 1 and 24),
  add constraint products_installments_chk check (
    interest_free_installments is null or max_installments is null
    or interest_free_installments <= max_installments);
