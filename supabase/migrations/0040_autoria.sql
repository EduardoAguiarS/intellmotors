-- 0040: QUEM FEZ E QUANDO (autoria). Desenho em docs/AUDITORIA.md.
--
-- Parte A (todas as tabelas de cadastro e de operação): cada registro passa a ter
--   created_at / created_by / created_via  → quando foi criado, por quem e por onde
--   updated_at / updated_by / updated_via  → a última alteração
-- preenchidos por um gatilho do próprio banco (zz_stamp): ninguém precisa lembrar de gravar e o navegador não
-- consegue escolher o autor.
--
-- Parte B (onde mexe com dinheiro, estoque ou acesso): histórico completo em change_log, com o antes e o depois
-- de cada campo alterado. Tabelas: produtos e variações (preço), cupons, configurações de pagamento, áreas e
-- fretes, lojas, equipe, cargos e permissões. Pedidos e estoque já têm histórico próprio.
--
-- Como o banco sabe QUEM foi:
--   - pessoa logada usando o banco direto: auth.uid();
--   - servidor do site (chave de serviço): o site envia o cabeçalho x-actor com o id de quem está logado,
--     conferido no Supabase (src/lib/supabase/server.ts). Só é aceito vindo da chave de serviço, que nunca vai
--     ao navegador; quem chama com a chave pública não consegue se passar por outra pessoa;
--   - ninguém logado = "Sistema", com o "por onde" (via): Mercado Pago, verificação do Mercado Pago, rotina de
--     expirar pedidos…
-- Registros antigos ficam com autor vazio ("antes do registro de autoria").

-- ------------------------------------------------------------------
-- Quem está fazendo e por onde
-- ------------------------------------------------------------------
create or replace function app_actor() returns uuid
language plpgsql stable set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_hdr text;
begin
  if v_uid is not null then return v_uid; end if;
  if coalesce(auth.role(), '') = 'service_role' then
    begin
      v_hdr := (nullif(current_setting('request.headers', true), '')::json) ->> 'x-actor';
      if v_hdr ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        return v_hdr::uuid;
      end if;
    exception when others then
      return null;
    end;
  end if;
  return null;
end $$;

-- painel | site | mercado_pago | mp_verificacao | rotina_expirar | servidor | sistema
create or replace function app_via() returns text
language plpgsql stable set search_path = public as $$
declare v text := nullif(current_setting('app.via', true), '');
begin
  if v is not null then return v; end if; -- marcado pela própria rotina
  if coalesce(auth.role(), '') = 'service_role' then
    begin
      v := nullif((nullif(current_setting('request.headers', true), '')::json) ->> 'x-actor-via', '');
    exception when others then
      v := null;
    end;
    return coalesce(left(v, 40), 'servidor');
  end if;
  if auth.role() in ('authenticated', 'anon') then return 'site'; end if;
  return 'sistema';
end $$;

-- O servidor (chave de serviço) e as rotinas do banco podem informar o autor explicitamente; o navegador, não.
create or replace function app_trusted() returns boolean
language sql stable as $$
  select coalesce(auth.role(), 'service_role') = 'service_role'
$$;

-- ------------------------------------------------------------------
-- Parte A: carimbo de criação e de última alteração
-- ------------------------------------------------------------------
create or replace function stamp_row() returns trigger
language plpgsql set search_path = public as $$
declare v_actor uuid := app_actor();
begin
  -- recálculo automático do total da variação (0031/0038): não é alteração de ninguém
  if tg_op = 'UPDATE' and coalesce(current_setting('app.stock_sync', true), 'off') = 'on' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(v_actor, case when app_trusted() then new.created_by end);
    new.created_via := coalesce(case when app_trusted() then new.created_via end, app_via());
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
    new.updated_via := new.created_via;
  else
    -- a criação não muda depois
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.created_via := old.created_via;
    new.updated_at := now();
    new.updated_by := coalesce(
      v_actor,
      case when app_trusted() and new.updated_by is distinct from old.updated_by then new.updated_by end
    );
    new.updated_via := app_via();
  end if;
  return new;
end $$;

-- ------------------------------------------------------------------
-- Parte B: histórico completo (antes e depois de cada campo)
-- ------------------------------------------------------------------
create table if not exists change_log (
  id bigserial primary key,
  table_name text not null,
  row_key text not null,                      -- id do registro (ou "a:b" para chaves de duas colunas)
  op text not null check (op in ('insert', 'update', 'delete')),
  changes jsonb not null,                     -- update: {"campo": {"de": x, "para": y}}; insert/delete: o registro
  actor uuid,                                 -- null = sistema
  via text,
  at timestamptz not null default now()
);
create index if not exists change_log_row_idx on change_log (table_name, row_key, at desc);
create index if not exists change_log_at_idx on change_log (at desc);

-- só o servidor lê (depois de conferir a permissão da tela); ninguém grava direto, só o gatilho
alter table change_log enable row level security;
revoke all on change_log from anon, authenticated;
grant select on change_log to service_role;
grant usage, select on sequence change_log_id_seq to service_role;

-- argumentos do gatilho: 1) colunas da chave, separadas por vírgula; 2) colunas a ignorar, ex.: '{stock,reserved}'
create or replace function log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_ignore text[] := array['created_at', 'created_by', 'created_via', 'updated_at', 'updated_by', 'updated_via']
                     || coalesce(tg_argv[1]::text[], '{}'::text[]);
  v_key text;
  v_changes jsonb := '{}'::jsonb;
  v_actor uuid;
  k text;
begin
  if coalesce(current_setting('app.stock_sync', true), 'off') = 'on' then return null; end if;

  select string_agg(v_row ->> c, ':') into v_key from unnest(string_to_array(tg_argv[0], ',')) as c;

  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(v_new) loop
      if k <> all (v_ignore) and (v_new -> k) is distinct from (v_old -> k) then
        v_changes := v_changes || jsonb_build_object(k, jsonb_build_object('de', v_old -> k, 'para', v_new -> k));
      end if;
    end loop;
    if v_changes = '{}'::jsonb then return null; end if; -- só mudou o que é ignorado
  else
    v_changes := v_row - v_ignore;
  end if;

  v_actor := coalesce(app_actor(), case when tg_op <> 'DELETE' then nullif(v_new ->> 'updated_by', '')::uuid end);
  insert into change_log (table_name, row_key, op, changes, actor, via)
  values (tg_table_name, coalesce(v_key, '?'), lower(tg_op), v_changes, v_actor, app_via());
  return null;
end $$;

-- ------------------------------------------------------------------
-- Aplicar nas tabelas
-- ------------------------------------------------------------------
do $$
declare
  t text;
  a_tables text[] := array[
    'banners', 'categories', 'coupons', 'coupon_stores', 'featured_products', 'home_popup',
    'orders', 'payments', 'product_images', 'product_variants', 'products', 'profiles',
    'role_permissions', 'roles', 'sale_release_requests', 'sale_release_tokens', 'service_areas',
    'staff_invites', 'staff_store_access', 'staff_users', 'stock_alerts', 'store_settings',
    'store_stock', 'stores', 'support_messages', 'support_tickets'
  ];
begin
  foreach t in array a_tables loop
    -- criação: tabelas que não tinham data ficam vazias nos registros antigos (não dá para saber)
    if not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = t and column_name = 'created_at') then
      execute format('alter table %I add column created_at timestamptz', t);
    end if;
    execute format('alter table %I alter column created_at set default now()', t);
    execute format('alter table %I add column if not exists created_by uuid', t);
    execute format('alter table %I add column if not exists created_via text', t);

    -- última alteração: onde não existia, começa igual à criação (e não "hoje")
    if not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = t and column_name = 'updated_at') then
      execute format('alter table %I add column updated_at timestamptz', t);
      execute format('update %I set updated_at = created_at where created_at is not null', t);
    end if;
    execute format('alter table %I alter column updated_at set default now()', t);
    execute format('alter table %I add column if not exists updated_by uuid', t);
    execute format('alter table %I add column if not exists updated_via text', t);

    execute format('drop trigger if exists zz_stamp on %I', t);
    execute format('create trigger zz_stamp before insert or update on %I for each row execute function stamp_row()', t);
  end loop;
end $$;

-- histórico completo (B): chave e colunas ignoradas por tabela
drop trigger if exists zz_log_change on products;
create trigger zz_log_change after insert or update or delete on products
  for each row execute function log_change('id');

drop trigger if exists zz_log_change on product_variants;
create trigger zz_log_change after insert or update or delete on product_variants
  for each row execute function log_change('id', '{stock,reserved}'); -- saldo tem histórico próprio (movimentações)

drop trigger if exists zz_log_change on coupons;
create trigger zz_log_change after insert or update or delete on coupons
  for each row execute function log_change('id');

drop trigger if exists zz_log_change on coupon_stores;
create trigger zz_log_change after insert or delete on coupon_stores
  for each row execute function log_change('coupon_id,store_id');

drop trigger if exists zz_log_change on store_settings;
create trigger zz_log_change after insert or update or delete on store_settings
  for each row execute function log_change('id');

drop trigger if exists zz_log_change on service_areas;
create trigger zz_log_change after insert or update or delete on service_areas
  for each row execute function log_change('id');

drop trigger if exists zz_log_change on stores;
create trigger zz_log_change after insert or update or delete on stores
  for each row execute function log_change('id');

drop trigger if exists zz_log_change on roles;
create trigger zz_log_change after insert or update or delete on roles
  for each row execute function log_change('id');

drop trigger if exists zz_log_change on role_permissions;
create trigger zz_log_change after insert or delete on role_permissions
  for each row execute function log_change('role_id,module,action');

drop trigger if exists zz_log_change on staff_users;
create trigger zz_log_change after insert or update or delete on staff_users
  for each row execute function log_change('user_id', '{push_muted}'); -- preferência pessoal de avisos

drop trigger if exists zz_log_change on staff_store_access;
create trigger zz_log_change after insert or delete on staff_store_access
  for each row execute function log_change('user_id,store_id');

drop trigger if exists zz_log_change on staff_invites;
create trigger zz_log_change after insert or update or delete on staff_invites
  for each row execute function log_change('id', '{token}'); -- o link do convite é segredo: não vai para o histórico

-- ------------------------------------------------------------------
-- Rotina de expirar pedidos: aparece como "Sistema · rotina de expirar pedidos"
-- (se o agendador não permitir a troca, segue funcionando e aparece só como "Sistema")
-- ------------------------------------------------------------------
do $$
begin
  perform cron.alter_job(
    job_id := j.jobid,
    command := 'select set_config(''app.via'', ''rotina_expirar'', false); ' || j.command
  )
  from cron.job j
  where j.jobname = 'expire-stale-orders' and j.command not like '%app.via%';
exception when others then
  raise notice 'autoria: não deu para marcar a rotina expire-stale-orders (%)', sqlerrm;
end $$;
