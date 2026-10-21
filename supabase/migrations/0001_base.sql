-- 0001_base.sql — tipos, perfis, cargos, permissões e auditoria
create extension if not exists pgcrypto;
create extension if not exists pg_cron;

create type order_status as enum (
  'awaiting_payment','paid','preparing','out_for_delivery','ready_for_pickup',
  'delivered','cancelled','expired'
);
create type payment_method as enum ('mercadopago_pix','mercadopago_card','seller_direct');
create type payment_status as enum ('pending','approved','rejected','refunded','cancelled');
create type delivery_method as enum ('delivery','pickup');
create type movement_reason as enum ('entry','sale','reserve','release','adjustment','manual_sale');
create type release_status as enum ('pending','released','refused','expired','used');
create type ticket_type as enum ('question','maintenance','warranty','other');
create type ticket_status as enum ('open','in_progress','resolved');
create type coupon_kind as enum ('percent','fixed');

-- updated_at genérico
create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- PERFIL DO CLIENTE (1:1 com auth.users)
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  whatsapp text,            -- somente dígitos, com DDD
  cpf text unique,          -- somente dígitos, validado na aplicação
  birth_date date,
  cep text, street text, number text, complement text,
  district text, city text, state char(2),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create trigger profiles_updated before update on profiles for each row execute function set_updated_at();

-- cria o perfil automaticamente no cadastro (e-mail ou Google)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- CARGOS E PERMISSÕES DO CMS
create table roles (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  is_superadmin boolean default false,
  created_at timestamptz default now()
);

-- módulos: products, inventory, orders, coupons, customers, areas, releases,
--          content, support, newsletter, staff
-- ações: read, write
create table role_permissions (
  role_id uuid references roles(id) on delete cascade,
  module text not null,
  action text not null check (action in ('read','write')),
  primary key (role_id, module, action)
);

create table staff_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role_id uuid not null references roles(id),
  display_name text,
  active boolean default true,
  invited_by uuid references auth.users(id),
  created_at timestamptz default now()
);

-- helpers usados pelas políticas RLS
create or replace function is_staff() returns boolean language sql stable as $$
  select exists (select 1 from staff_users where user_id = auth.uid() and active)
$$;

create or replace function is_superadmin() returns boolean language sql stable as $$
  select exists (
    select 1 from staff_users s join roles r on r.id = s.role_id
    where s.user_id = auth.uid() and s.active and r.is_superadmin)
$$;

create or replace function has_permission(p_module text, p_action text)
returns boolean language sql stable as $$
  select is_superadmin() or exists (
    select 1 from staff_users s
    join role_permissions rp on rp.role_id = s.role_id
    where s.user_id = auth.uid() and s.active
      and rp.module = p_module and rp.action = p_action)
$$;

create table audit_log (
  id bigserial primary key,
  actor uuid references auth.users(id),
  action text not null,   -- ex.: 'order.cancel', 'release.approve', 'stock.adjust'
  entity text, entity_id text,
  data jsonb,
  created_at timestamptz default now()
);
