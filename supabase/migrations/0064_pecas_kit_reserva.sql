-- 0064: PEÇAS DO KIT: RESERVA NO FECHAMENTO E BAIXA NA INSTALAÇÃO (decidido em 25/11/2026).
--
-- Pedido solar com kit (solar_quotes.product_id) que vai para "Fechado": reserva as peças do kit na loja do pedido,
-- só o que houver (a reserva nunca passa do saldo físico: store_stock reserved <= stock). O que falta fica anotado.
-- Instalação (appointments.kind = instalacao, ligada ao pedido) marcada "Concluído": as peças saem do estoque
-- (quantidade total do kit, custo médio do momento, ligadas ao pedido em inventory_movements.solar_quote_id).
-- Se faltar peça na prateleira, a conclusão é recusada (kit_part_missing:<peça>) e nada muda.
-- Pedido que sai de "Fechado" antes da instalação: a reserva volta.
-- Peça = 1ª variação ativa do produto da peça; quantidade fracionada (ex.: 2,5 m) arredonda para cima.

alter table inventory_movements
  add column if not exists solar_quote_id uuid references solar_quotes(id) on delete set null;
create index if not exists inventory_movements_solar_quote_idx on inventory_movements (solar_quote_id) where solar_quote_id is not null;

create table if not exists solar_quote_parts (
  quote_id uuid not null references solar_quotes(id) on delete cascade,
  variant_id uuid not null references product_variants(id) on delete restrict,
  store_id uuid not null references stores(id),
  needed int not null check (needed > 0),
  reserved int not null default 0 check (reserved >= 0 and reserved <= needed),
  status text not null default 'reservado' check (status in ('reservado', 'baixado', 'liberado')),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  primary key (quote_id, variant_id)
);
comment on table solar_quote_parts is 'Peças do kit de cada pedido solar: quanto precisa, quanto foi reservado e se já saiu na instalação.';

alter table solar_quote_parts enable row level security;
drop policy if exists solar_quote_parts_read on solar_quote_parts;
create policy solar_quote_parts_read on solar_quote_parts for select using (has_permission('solar', 'read') and can_store(store_id));
revoke all on solar_quote_parts from anon;
grant select on solar_quote_parts to authenticated;
grant select, insert, update, delete on solar_quote_parts to service_role;

create or replace function solar_quote_reserve_parts(p_quote uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  q solar_quotes;
  r record;
  v_avail int;
  v_take int;
begin
  select * into q from solar_quotes where id = p_quote;
  if q.id is null or q.product_id is null then return; end if;
  if exists (select 1 from solar_quote_parts where quote_id = p_quote and status in ('reservado', 'baixado')) then return; end if;
  delete from solar_quote_parts where quote_id = p_quote and status = 'liberado';

  for r in
    select (select v.id from product_variants v where v.product_id = k.part_id order by v.active desc nulls last, v.id limit 1) as variant_id,
           ceil(k.quantity)::int as needed
      from kit_items k
     where k.kit_id = q.product_id
  loop
    continue when r.variant_id is null or r.needed < 1;
    select greatest(s.stock - s.reserved, 0) into v_avail
      from store_stock s where s.store_id = q.store_id and s.variant_id = r.variant_id
       for update;
    v_take := least(coalesce(v_avail, 0), r.needed);
    if v_take > 0 then
      update store_stock set reserved = reserved + v_take, updated_at = now()
       where store_id = q.store_id and variant_id = r.variant_id;
      insert into inventory_movements (variant_id, quantity, reason, note, store_id, solar_quote_id)
      values (r.variant_id, 0, 'reserve', 'Reserva do kit · pedido solar ' || coalesce(q.code, ''), q.store_id, q.id);
    end if;
    insert into solar_quote_parts (quote_id, variant_id, store_id, needed, reserved)
    values (q.id, r.variant_id, q.store_id, r.needed, v_take);
  end loop;
end $$;

create or replace function solar_quote_release_parts(p_quote uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  for r in select * from solar_quote_parts where quote_id = p_quote and status = 'reservado' for update loop
    if r.reserved > 0 then
      update store_stock set reserved = greatest(reserved - r.reserved, 0), updated_at = now()
       where store_id = r.store_id and variant_id = r.variant_id;
      insert into inventory_movements (variant_id, quantity, reason, note, store_id, solar_quote_id)
      values (r.variant_id, 0, 'release', 'Reserva do kit devolvida', r.store_id, p_quote);
    end if;
    update solar_quote_parts set status = 'liberado', done_at = now() where quote_id = p_quote and variant_id = r.variant_id;
  end loop;
end $$;

create or replace function solar_quote_consume_parts(p_quote uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  q solar_quotes;
  r record;
  v_name text;
begin
  select * into q from solar_quotes where id = p_quote;
  if q.id is null then return; end if;
  -- fechado sem reserva (ex.: o kit foi escolhido depois): reserva agora e baixa em seguida
  if q.status = 'won' and not exists (select 1 from solar_quote_parts where quote_id = p_quote and status in ('reservado', 'baixado')) then
    perform solar_quote_reserve_parts(p_quote);
  end if;
  for r in select * from solar_quote_parts where quote_id = p_quote and status = 'reservado' for update loop
    if r.reserved > 0 then
      update store_stock set reserved = greatest(reserved - r.reserved, 0), updated_at = now()
       where store_id = r.store_id and variant_id = r.variant_id;
    end if;
    begin
      insert into inventory_movements (variant_id, quantity, reason, actor, note, store_id, solar_quote_id)
      values (r.variant_id, -r.needed, 'sale', p_actor, 'Instalação do kit · pedido solar ' || coalesce(q.code, ''), r.store_id, p_quote);
    exception when others then
      select p.name into v_name from product_variants v join products p on p.id = v.product_id where v.id = r.variant_id;
      raise exception 'kit_part_missing:%', coalesce(v_name, r.variant_id::text);
    end;
    update solar_quote_parts set status = 'baixado', done_at = now() where quote_id = p_quote and variant_id = r.variant_id;
  end loop;
end $$;

revoke execute on function solar_quote_reserve_parts(uuid) from public, anon, authenticated;
revoke execute on function solar_quote_release_parts(uuid) from public, anon, authenticated;
revoke execute on function solar_quote_consume_parts(uuid, uuid) from public, anon, authenticated;

-- gatilhos: Fechado reserva, sair de Fechado devolve; instalação concluída dá baixa
create or replace function solar_quote_parts_on_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'won' and old.status is distinct from 'won' then
    perform solar_quote_reserve_parts(new.id);
  elsif old.status = 'won' and new.status is distinct from 'won' then
    perform solar_quote_release_parts(new.id);
  end if;
  return new;
end $$;
drop trigger if exists solar_quotes_parts on solar_quotes;
create trigger solar_quotes_parts after update of status on solar_quotes
  for each row execute function solar_quote_parts_on_status();

create or replace function appointment_consume_kit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'instalacao' and new.status = 'concluido' and old.status is distinct from 'concluido' and new.quote_id is not null then
    perform solar_quote_consume_parts(new.quote_id, auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists appointments_consume_kit on appointments;
create trigger appointments_consume_kit after update of status on appointments
  for each row execute function appointment_consume_kit();
