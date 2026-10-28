-- 0030: MULTILOJA · etapa 1 (base). Desenho completo em docs/MULTILOJA.md.
--
-- Cria o cadastro de lojas e liga a uma loja tudo o que é "da loja": pedidos, movimentações de estoque,
-- áreas de entrega, chamados, pedidos de liberação, avise-me, carrinhos e avisos da equipe.
-- Tudo o que já existe vira a LOJA 1 (Presidente Venceslau, com os dados de src/lib/store.ts).
--
-- NADA MUDA PARA O CLIENTE NEM PARA A EQUIPE nesta etapa:
--   - as colunas store_id têm valor padrão = loja principal, então o código atual (que ainda não sabe de
--     lojas) continua gravando normalmente;
--   - o estoque continua em product_variants; o estoque por loja entra na etapa 2, junto com as funções
--     de reserva/pagamento/cancelamento, para os dois mudarem na mesma hora;
--   - as regras de acesso por loja (can_store) são criadas aqui, mas passam a valer na etapa 3, junto com
--     a tela de equipe que define as lojas de cada pessoa.

-- ------------------------------------------------------------------
-- Lojas
-- ------------------------------------------------------------------
create table if not exists stores (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9-]+$'),
  name text not null,                       -- ex.: "Intell Presidente Venceslau"
  city text not null,
  state char(2) not null,
  cep text check (cep is null or cep ~ '^[0-9]{8}$'),
  street text,
  number text,
  district text,
  complement text,
  lat double precision,
  lng double precision,
  whatsapp text,                            -- só dígitos, com DDI (ex.: 5518997664152)
  phone text,
  hours text,                               -- texto livre: "Seg–Sex 8h–18h · Sáb 8h–12h"
  pickup_enabled boolean not null default true,
  cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'), -- opcional (nota fiscal ainda não definida)
  photo_path text,
  active boolean not null default true,
  is_default boolean not null default false, -- loja principal: usada quando nada indicar outra
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- no máximo uma loja principal
create unique index if not exists stores_one_default on stores (is_default) where is_default;
drop trigger if exists stores_updated on stores;
create trigger stores_updated before update on stores for each row execute function set_updated_at();

-- Loja 1: os dados que hoje estão em src/lib/store.ts
insert into stores (slug, name, city, state, street, number, whatsapp, hours, is_default, sort_order)
select 'presidente-venceslau', 'Intell Presidente Venceslau', 'Presidente Venceslau', 'SP',
       'Av. Tiradentes', '646', '5518997664152', 'Seg–Sex 8h–18h · Sáb 8h–12h', true, 1
where not exists (select 1 from stores);

-- Loja principal (padrão de todas as colunas store_id abaixo)
create or replace function default_store_id() returns uuid language sql stable as $$
  select id from stores where is_default limit 1
$$;

alter table stores enable row level security;
drop policy if exists stores_public on stores;
drop policy if exists stores_staff on stores;
-- o site precisa ler as lojas ativas (seletor, endereço, WhatsApp); a equipe vê todas
create policy stores_public on stores for select using (active or is_staff());
create policy stores_staff on stores for all
  using (has_permission('stores', 'write')) with check (has_permission('stores', 'write'));
grant select on stores to anon, authenticated;
grant insert, update, delete on stores to authenticated;
grant select, insert, update, delete on stores to service_role;

-- ------------------------------------------------------------------
-- store_id em tudo o que é "da loja" (os registros que já existem recebem a Loja 1)
-- ------------------------------------------------------------------
alter table orders                add column if not exists store_id uuid references stores(id) default default_store_id();
alter table inventory_movements   add column if not exists store_id uuid references stores(id) default default_store_id();
alter table service_areas         add column if not exists store_id uuid references stores(id) default default_store_id();
alter table support_tickets       add column if not exists store_id uuid references stores(id) default default_store_id();
alter table sale_release_requests add column if not exists store_id uuid references stores(id) default default_store_id();
alter table stock_alerts          add column if not exists store_id uuid references stores(id) on delete cascade default default_store_id();
alter table carts                 add column if not exists store_id uuid references stores(id) default default_store_id();
alter table staff_notifications   add column if not exists store_id uuid references stores(id) default default_store_id();

-- garantia para linhas antigas (caso alguma tenha ficado vazia) e depois obrigatório
update orders                set store_id = default_store_id() where store_id is null;
update inventory_movements   set store_id = default_store_id() where store_id is null;
update service_areas         set store_id = default_store_id() where store_id is null;
update support_tickets       set store_id = default_store_id() where store_id is null;
update sale_release_requests set store_id = default_store_id() where store_id is null;
update stock_alerts          set store_id = default_store_id() where store_id is null;
update carts                 set store_id = default_store_id() where store_id is null;

alter table orders                alter column store_id set not null;
alter table inventory_movements   alter column store_id set not null;
alter table service_areas         alter column store_id set not null;
alter table support_tickets       alter column store_id set not null;
alter table sale_release_requests alter column store_id set not null;
alter table stock_alerts          alter column store_id set not null;
alter table carts                 alter column store_id set not null;
-- staff_notifications.store_id pode ficar vazio: aviso da rede (vai para quem vê todas as lojas)

create index if not exists orders_store_idx on orders (store_id, created_at desc);
create index if not exists inventory_movements_store_idx on inventory_movements (store_id, variant_id, created_at desc);
create index if not exists service_areas_store_idx on service_areas (store_id);
create index if not exists support_tickets_store_idx on support_tickets (store_id, created_at desc);
create index if not exists sale_release_requests_store_idx on sale_release_requests (store_id, created_at desc);

-- loja preferida do cliente (vale no celular e no computador)
alter table profiles add column if not exists preferred_store_id uuid references stores(id) on delete set null;

-- ------------------------------------------------------------------
-- Equipe por loja (passa a valer na etapa 3)
-- ------------------------------------------------------------------
alter table staff_users add column if not exists all_stores boolean not null default true;

create table if not exists staff_store_access (
  user_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  primary key (user_id, store_id)
);
alter table staff_store_access enable row level security;
drop policy if exists staff_store_access_read on staff_store_access;
create policy staff_store_access_read on staff_store_access for select using (is_staff());
-- escrita só pelo servidor (tela Equipe confere a permissão staff:write)
grant select on staff_store_access to authenticated;
grant select, insert, update, delete on staff_store_access to service_role;

-- A pessoa logada pode ver/agir nesta loja? (superadmin e quem tem "todas as lojas": sempre)
create or replace function can_store(p_store uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from staff_users s
    left join roles r on r.id = s.role_id
    where s.user_id = auth.uid() and s.active
      and (coalesce(r.is_superadmin, false) or s.all_stores
           or exists (select 1 from staff_store_access a where a.user_id = s.user_id and a.store_id = p_store))
  )
$$;

-- ------------------------------------------------------------------
-- Cupons por loja (vazio = vale em todas; passa a valer na etapa 2)
-- ------------------------------------------------------------------
create table if not exists coupon_stores (
  coupon_id uuid not null references coupons(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  primary key (coupon_id, store_id)
);
alter table coupon_stores enable row level security;
drop policy if exists coupon_stores_staff_read on coupon_stores;
create policy coupon_stores_staff_read on coupon_stores for select using (has_permission('coupons', 'read'));
grant select on coupon_stores to authenticated;
grant select, insert, update, delete on coupon_stores to service_role;

-- ------------------------------------------------------------------
-- Conferência: nada pode ter ficado sem loja (se falhar, a migration inteira é desfeita)
-- ------------------------------------------------------------------
do $$
declare v_missing int;
begin
  if (select count(*) from stores where is_default) <> 1 then
    raise exception 'multiloja: precisa existir exatamente 1 loja principal';
  end if;
  select (select count(*) from orders where store_id is null)
       + (select count(*) from inventory_movements where store_id is null)
       + (select count(*) from service_areas where store_id is null)
       + (select count(*) from support_tickets where store_id is null)
       + (select count(*) from sale_release_requests where store_id is null)
       + (select count(*) from stock_alerts where store_id is null)
       + (select count(*) from carts where store_id is null)
    into v_missing;
  if v_missing > 0 then
    raise exception 'multiloja: % registro(s) ficaram sem loja', v_missing;
  end if;
end $$;
