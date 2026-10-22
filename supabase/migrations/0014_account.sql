-- 0014_account.sql — número de pedido não sequencial e cadastro completo.

-- ------------------------------------------------------------------
-- Número do pedido: 6 dígitos sorteados, sem repetir.
-- Evita expor o volume de vendas (#5 = quinto pedido) e adivinhar pedido alheio.
-- Pedidos antigos mantêm o número que já têm.
-- ------------------------------------------------------------------
create or replace function gen_order_number() returns int language plpgsql volatile as $$
declare n int;
begin
  loop
    n := 100000 + floor(random() * 900000)::int;
    exit when not exists (select 1 from orders where number = n);
  end loop;
  return n;
end $$;

alter table orders alter column number set default gen_order_number();

-- ------------------------------------------------------------------
-- Perfil: telefone pode não ser WhatsApp
-- (a coluna whatsapp guarda o telefone de contato; o flag diz se dá para chamar no WhatsApp)
-- ------------------------------------------------------------------
alter table profiles add column phone_is_whatsapp boolean not null default true;

-- Cadastro por e-mail já traz CPF, nascimento e telefone nos metadados: copia para o perfil.
-- Login com Google não traz: o perfil é completado no primeiro checkout.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into profiles (id, full_name, cpf, birth_date, whatsapp, phone_is_whatsapp)
  values (
    new.id,
    coalesce(m->>'full_name', m->>'name'),
    nullif(regexp_replace(coalesce(m->>'cpf', ''), '\D', '', 'g'), ''),
    case when coalesce(m->>'birth_date', '') ~ '^\d{4}-\d{2}-\d{2}$' then (m->>'birth_date')::date end,
    nullif(regexp_replace(coalesce(m->>'phone', ''), '\D', '', 'g'), ''),
    coalesce((m->>'phone_is_whatsapp')::boolean, true)
  );
  return new;
end $$;
