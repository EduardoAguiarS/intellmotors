-- 0056: código aleatório do pedido de orçamento solar (ex.: SOL-7K3F9Q), no lugar do número sequencial na tela.
-- O número (#1, #2…) contava quantos orçamentos a loja recebe; ele continua só por dentro (ordem).
-- Letras e números que não se confundem ao ditar/digitar (sem I, L, O, 0 e 1).
create or replace function solar_new_code() returns text language plpgsql as $$
declare
  chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
  i int;
begin
  loop
    c := 'SOL-';
    for i in 1..6 loop
      c := c || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    exit when not exists (select 1 from solar_quotes where code = c);
  end loop;
  return c;
end $$;

alter table solar_quotes add column if not exists code text;
update solar_quotes set code = solar_new_code() where code is null;
alter table solar_quotes alter column code set default solar_new_code();
alter table solar_quotes alter column code set not null;
create unique index if not exists solar_quotes_code_key on solar_quotes (code);

-- aviso no celular da equipe: com o código
create or replace function staff_push_solar_quote() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform notify_staff('solar', '☀️ Orçamento solar ' || new.code,
      coalesce(nullif(split_part(new.name, ' ', 1), ''), 'Cliente') || ' · ' || new.city || ' · ' ||
        case new.customer_type::text
          when 'residencial' then 'casa' when 'comercial' then 'comércio'
          when 'rural' then 'propriedade rural' else 'indústria' end ||
        coalesce(' · conta de ' || brl_text(new.bill_value_cents), '') ||
        case when new.bill_path is not null then ' · com foto da conta' else '' end,
      '/admin/solar/' || new.id, new.store_id);
  exception when others then
    raise warning 'push da equipe (orçamento solar %): %', new.code, sqlerrm;
  end;
  return new;
end $$;

comment on column solar_quotes.code is 'Código do pedido mostrado ao cliente e à equipe (aleatório; não revela quantos pedidos existem).';
