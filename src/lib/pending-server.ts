import { createServiceClient } from "@/lib/supabase/server";

/**
 * Dados do banco para as pendências do cadastro (src/lib/pending.ts):
 *   - neverStocked: variações sem nenhuma movimentação de estoque nas lojas vistas (estoque ainda não lançado);
 *   - costMissing: variações sem custo médio nas lojas vistas (null quando a pessoa não vê custo).
 * Usa a chave de serviço porque devolve só ids (a tela que chama já conferiu a permissão de produtos/custo).
 * `storeIds` null = todas as lojas.
 */
export async function pendingContext(
  variantIds: string[],
  storeIds: string[] | null,
  canSeeCost: boolean
): Promise<{ neverStocked: Set<string>; costMissing: Set<string> | null }> {
  if (!variantIds.length) return { neverStocked: new Set(), costMissing: canSeeCost ? new Set() : null };
  const db = createServiceClient();

  // sem estoque lançado: a função do banco já agrupa (0079), sem o limite de 1.000 linhas da API
  const { data: never } = await db.rpc("variants_never_stocked", { p_variants: variantIds, ...(storeIds ? { p_stores: storeIds } : {}) });
  const neverStocked = new Set<string>(never ?? []);

  // custo médio: no máximo uma linha por loja e variação; em lotes para não estourar o tamanho do endereço
  const costed = new Set<string>();
  if (canSeeCost) {
    for (let i = 0; i < variantIds.length; i += 100) {
      let cq = db.from("store_stock_cost").select("variant_id").in("variant_id", variantIds.slice(i, i + 100));
      if (storeIds) cq = cq.in("store_id", storeIds);
      const { data: costs } = await cq;
      for (const c of costs ?? []) costed.add(c.variant_id);
    }
  }

  return {
    neverStocked,
    costMissing: canSeeCost ? new Set(variantIds.filter((id) => !costed.has(id))) : null,
  };
}
