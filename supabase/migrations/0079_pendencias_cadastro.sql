-- 0079: PENDÊNCIAS DO CADASTRO (17/12/2026, complemento da 0078).
--
-- Por quê: o filtro "Pendentes" da lista de produtos e a tela "Revisar preços e estoque" precisam saber quais variações
-- NUNCA tiveram estoque lançado (diferente de "esgotado depois de vender"). Ler as movimentações pela API traria uma
-- linha por venda e esbarraria no limite de 1.000 linhas por resposta; esta função devolve só os ids, já agrupados.
--
-- p_stores null = todas as lojas. Movimentação de quantidade 0 ("Custo informado", 0060) não conta como estoque lançado.
-- Só o servidor do site chama (chave de serviço): execução fechada para o público.

create or replace function variants_never_stocked(p_variants uuid[], p_stores uuid[] default null)
returns setof uuid
language sql stable security definer set search_path = public as $$
  select v.id
    from unnest(p_variants) as v(id)
   where not exists (
     select 1 from inventory_movements m
      where m.variant_id = v.id
        and m.quantity <> 0
        and (p_stores is null or m.store_id = any(p_stores))
   );
$$;

revoke all on function variants_never_stocked(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function variants_never_stocked(uuid[], uuid[]) to service_role;
