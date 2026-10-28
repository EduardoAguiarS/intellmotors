-- 0034: MULTILOJA · etapa 3b. Áreas de entrega por loja.
--
-- Cada loja cadastra as próprias áreas (Painel → Áreas atendidas, com a loja escolhida no seletor).
-- find_service_area passa a procurar só nas áreas de UMA loja:
--   - com p_store: nas áreas daquela loja (o "Testar CEP" do painel usa assim);
--   - sem p_store: nas áreas da LOJA PRINCIPAL. É assim que o checkout e o "Calcular frete" do site chamam.
--
-- Por que o checkout fica só com a principal até a etapa 4: o pedido ainda sai sempre do estoque da principal.
-- Se o checkout aceitasse um CEP atendido pelo Bataguassu, o cliente compraria com a entrega de lá e o estoque
-- de Venceslau. Na etapa 4 o site passa a escolher a loja e o checkout procura nas áreas dela.

drop function if exists find_service_area(text);

create function find_service_area(p_cep text, p_store uuid default null)
returns service_areas language sql stable as $$
  select * from service_areas
  where active
    and store_id = coalesce(p_store, default_store_id())
    and regexp_replace(p_cep, '\D', '', 'g') between cep_start and cep_end
  order by (cep_end::bigint - cep_start::bigint) asc   -- faixa mais específica primeiro
  limit 1
$$;

grant execute on function find_service_area(text, uuid) to anon, authenticated, service_role;
