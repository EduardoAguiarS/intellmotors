-- 0078: PREÇO A DEFINIR (17/12/2026, ROADMAP "Decisões de 17/12", item 1).
--
-- Por quê: o cadastro começa com fotos tiradas na loja, antes de a loja fechar preços e estoque. O painel passa a aceitar
-- produto sem preço (preço 0 = "a definir"; a coluna já aceitava 0). Este gatilho é a garantia, no banco, de que um
-- produto sem preço NUNCA fica à venda: o site e o checkout só trabalham com produtos ativos, então basta impedir que um
-- produto vendido no site fique ativo com alguma variação ativa sem preço.
--
-- Vale para produto vendido no site: categoria que aparece no site (site_visible) e que não é "só orçamento". Kits "só
-- orçamento" e peças de categorias fora do site (materiais da instalação) podem ficar sem preço, como antes.
--
-- Erro: 'price_required' (o painel mostra uma mensagem em português). Não cria tabela: sem RLS nem grants novos.

create or replace function guard_sellable_price() returns trigger
language plpgsql set search_path = public as $$
declare
  v_product uuid;
  v_sold boolean;
begin
  -- o produto está à venda no site? (ativo, não é só orçamento e a categoria aparece no site)
  if tg_table_name = 'products' then
    v_product := new.id;
    -- valores novos da própria linha (no INSERT ela ainda não existe para consultar)
    select new.active is true and new.quote_only is not true and coalesce(
             (select c.site_visible from categories c where c.id = new.category_id), true)
      into v_sold;
  else
    v_product := new.product_id;
    select p.active is true and p.quote_only is not true and coalesce(c.site_visible, true)
      into v_sold
      from products p left join categories c on c.id = p.category_id
     where p.id = v_product;
  end if;

  if not coalesce(v_sold, false) then
    return new;
  end if;

  if tg_table_name = 'products' then
    if exists (select 1 from product_variants v
                where v.product_id = v_product and v.active is not false and v.price_cents = 0) then
      raise exception 'price_required' using hint = 'Produto à venda no site com variação ativa sem preço.';
    end if;
  elsif new.active is not false and new.price_cents = 0 then
    raise exception 'price_required' using hint = 'Variação ativa sem preço num produto à venda no site.';
  end if;

  return new;
end $$;

drop trigger if exists products_price_required on products;
create trigger products_price_required
  before insert or update of active, quote_only, category_id on products
  for each row execute function guard_sellable_price();

drop trigger if exists variants_price_required on product_variants;
create trigger variants_price_required
  before insert or update of price_cents, active, product_id on product_variants
  for each row execute function guard_sellable_price();
