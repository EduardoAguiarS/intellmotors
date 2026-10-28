-- 0032: Código do produto.
--
-- Número curto, automático e fixo para cada produto (ex.: 1042), para o cliente dizer "quero o 1042" no
-- WhatsApp e a equipe achar o produto rápido. Aparece no painel (lista e edição) e na página do produto.
--   - começa em 1001; os produtos que já existem recebem códigos na ordem em que foram cadastrados;
--   - nunca muda e nunca se repete (mesmo que o produto seja desativado);
--   - ninguém digita: o banco gera ao cadastrar. (O SKU de cada variação continua existindo, opcional.)

create sequence if not exists products_code_seq start 1001;

alter table products add column if not exists code int;

-- produtos que já existem: na ordem de cadastro
update products p set code = s.n
from (select id, 1000 + row_number() over (order by created_at, id) as n from products) s
where s.id = p.id and p.code is null;

-- o próximo código continua de onde parou
select setval('products_code_seq', greatest(1001, coalesce((select max(code) from products), 1000) + 1), false);

alter table products alter column code set default nextval('products_code_seq');
alter table products alter column code set not null;
alter sequence products_code_seq owned by products.code;
create unique index if not exists products_code_key on products (code);

-- o cadastro de produto no painel roda com o login da pessoa: precisa poder puxar o próximo número
grant usage on sequence products_code_seq to authenticated, service_role;

-- O código não pode ser trocado depois (é o que o cliente e a equipe usam para se referir ao produto)
create or replace function guard_product_code() returns trigger language plpgsql as $$
begin
  if new.code is distinct from old.code then
    raise exception 'O código do produto não pode ser alterado.';
  end if;
  return new;
end $$;

drop trigger if exists products_code_guard on products;
create trigger products_code_guard before update of code on products
  for each row execute function guard_product_code();
