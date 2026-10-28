-- 0038: MULTILOJA · etapa 3d-2. O estoque que o site usa = o da loja que vende pelo site (a principal).
--
-- Na 0031, product_variants.stock / reserved viraram a SOMA das lojas. Enquanto só a principal tinha estoque,
-- soma = principal. Agora o painel lança estoque em qualquer loja, e a soma passaria a enganar o site:
-- ex.: 0 em Venceslau e 2 no Bataguassu → o site mostraria "em estoque", o cliente iria até o fim do checkout
-- e só ali receberia "sem estoque" (o pedido ainda sai da principal até a etapa 4).
--
-- Até a etapa 4, product_variants.stock / reserved espelham a LOJA PRINCIPAL: site, checkout, avise-me e
-- avisos de estoque ficam coerentes com o que dá para vender. O total da rede aparece em Painel → Estoque
-- ("Todas as lojas"), calculado a partir de store_stock.
-- Na etapa 4 o site passa a ler o estoque da loja escolhida pelo cliente.

create or replace function sync_variant_totals() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id uuid := coalesce(new.variant_id, old.variant_id);
begin
  perform set_config('app.stock_sync', 'on', true);
  update product_variants pv set
    stock    = coalesce((select s.stock    from store_stock s where s.variant_id = v_id and s.store_id = default_store_id()), 0),
    reserved = coalesce((select s.reserved from store_stock s where s.variant_id = v_id and s.store_id = default_store_id()), 0)
  where pv.id = v_id;
  perform set_config('app.stock_sync', 'off', true);
  return null;
end $$;

-- realinha tudo agora (hoje só a principal tem estoque, então nada deve mudar)
do $$
begin
  perform set_config('app.stock_sync', 'on', true);
  update product_variants pv set
    stock    = coalesce(s.stock, 0),
    reserved = coalesce(s.reserved, 0)
  from product_variants v
  left join store_stock s on s.variant_id = v.id and s.store_id = default_store_id()
  where pv.id = v.id
    and (pv.stock is distinct from coalesce(s.stock, 0) or pv.reserved is distinct from coalesce(s.reserved, 0));
  perform set_config('app.stock_sync', 'off', true);
end $$;

-- conferência: o número do site bate com a loja principal
do $$
declare v_bad int;
begin
  select count(*) into v_bad
  from product_variants v
  left join store_stock s on s.variant_id = v.id and s.store_id = default_store_id()
  where v.stock <> coalesce(s.stock, 0) or v.reserved <> coalesce(s.reserved, 0);
  if v_bad > 0 then
    raise exception 'multiloja: % variação(ões) com estoque do site diferente da loja principal', v_bad;
  end if;
end $$;
