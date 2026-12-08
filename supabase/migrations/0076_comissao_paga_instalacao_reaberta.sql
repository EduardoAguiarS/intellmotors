-- 0076: COMISSÃO PAGA E INSTALAÇÃO REABERTA (decisões de 05/12/2026; pedido de 08/12).
--
-- 1) commission_payouts: o gestor marca a comissão do mês como paga. Guarda o valor pago e a "foto" do cálculo (vendas,
--    % e mínimo da época). Se depois a comissão daquele mês mudar (vendedor trocado, venda cancelada), a diferença vira
--    ajuste no próximo pagamento (calculado no painel, lib/commission-payouts.ts) e o mês antigo fica acertado.
--    Cada pessoa lê só os próprios pagamentos; quem tem staff:team lê todos. Grava só o servidor.
-- 2) Reabrir uma instalação concluída (ou cancelar depois de concluída) devolve as peças ao estoque e, se o pedido ainda
--    está Fechado, volta a reservá-las para ele. A devolução não dispara a reserva automática de outros pedidos.

create table if not exists commission_payouts (
  user_id uuid not null references auth.users(id) on delete cascade,
  month text not null check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  commission_cents int not null,
  adjustment_cents int not null default 0,
  mob_cents int not null default 0,
  sol_cents int not null default 0,
  sales_count int not null default 0,
  mob_bp int not null default 0,
  sol_bp int not null default 0,
  min_kind text not null default 'none',
  min_value int not null default 0,
  paid_at timestamptz not null default now(),
  paid_by uuid references auth.users(id) on delete set null,
  primary key (user_id, month)
);
comment on table commission_payouts is 'Comissão do mês marcada como paga (valor e foto do cálculo). Ajustes vão no pagamento seguinte.';

alter table commission_payouts enable row level security;
drop policy if exists commission_payouts_read on commission_payouts;
create policy commission_payouts_read on commission_payouts for select
  using (user_id = auth.uid() or has_permission('staff', 'team'));
revoke all on commission_payouts from anon;
grant select on commission_payouts to authenticated;
grant select, insert, update, delete on commission_payouts to service_role;

-- devolução de peças não dispara a reserva automática (0068) para outros pedidos
create or replace function inventory_solar_top_up() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.quantity > 0 and new.store_id is not null and coalesce(current_setting('app.skip_top_up', true), '') <> 'on' then
    perform solar_parts_top_up(new.store_id, new.variant_id);
  end if;
  return null;
end $$;

create or replace function solar_quote_unconsume_parts(p_quote uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  q solar_quotes;
  r record;
begin
  select * into q from solar_quotes where id = p_quote;
  if q.id is null then return; end if;
  -- outra instalação do mesmo pedido ainda concluída: as peças continuam baixadas
  if exists (select 1 from appointments where quote_id = p_quote and kind = 'instalacao' and status = 'concluido') then return; end if;
  perform set_config('app.skip_top_up', 'on', true);
  for r in select * from solar_quote_parts where quote_id = p_quote and status = 'baixado' for update loop
    insert into inventory_movements (variant_id, quantity, reason, actor, note, store_id, solar_quote_id)
    values (r.variant_id, r.needed, 'adjustment', p_actor, 'Instalação reaberta: peças de volta · pedido solar ' || coalesce(q.code, ''), r.store_id, p_quote);
    if q.status = 'won' then
      update store_stock set reserved = reserved + r.needed, updated_at = now()
       where store_id = r.store_id and variant_id = r.variant_id;
      update solar_quote_parts set status = 'reservado', reserved = r.needed, done_at = null
       where quote_id = p_quote and variant_id = r.variant_id;
    else
      update solar_quote_parts set status = 'liberado', reserved = 0, done_at = null
       where quote_id = p_quote and variant_id = r.variant_id;
    end if;
  end loop;
  perform set_config('app.skip_top_up', 'off', true);
end $$;
revoke execute on function solar_quote_unconsume_parts(uuid, uuid) from public, anon, authenticated;

create or replace function appointment_consume_kit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'instalacao' and new.quote_id is not null then
    if new.status = 'concluido' and old.status is distinct from 'concluido' then
      perform solar_quote_consume_parts(new.quote_id, auth.uid());
    elsif old.status = 'concluido' and new.status is distinct from 'concluido' then
      perform solar_quote_unconsume_parts(new.quote_id, auth.uid());
    end if;
  end if;
  return new;
end $$;
