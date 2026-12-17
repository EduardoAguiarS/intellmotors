/**
 * Custo estimado do orçamento solar (B3, 17/12/2026): quanto o kit + materiais custam à loja, pelo custo médio
 * (store_stock_cost) da loja do pedido. Serve para ver a margem da proposta antes de fechar; depois da instalação vale
 * o custo real da baixa. Funções puras (testadas em tests/unit/solar-cost.test.ts).
 */

export type Need = { variant_id: string; quantity: number };

/** Junta as necessidades por item (o kit e o avulso podem usar a mesma peça). Quantidade fracionada arredonda para cima, como na reserva. */
export function mergeNeeds(needs: Need[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const n of needs) {
    const q = Math.ceil(n.quantity);
    if (q > 0) out.set(n.variant_id, (out.get(n.variant_id) ?? 0) + q);
  }
  return out;
}

/** Soma o custo; item sem custo médio na loja conta em `missing` (o valor fica subestimado). */
export function estimateCost(needs: Map<string, number>, avgCost: Map<string, number>) {
  let costCents = 0;
  let missing = 0;
  for (const [variant, qty] of needs) {
    const c = avgCost.get(variant);
    if (c == null) missing++;
    else costCents += qty * c;
  }
  return { costCents, missing };
}

/** Margem da proposta sobre o custo: valor e porcentagem do preço (null se não há proposta). */
export function proposalMargin(proposalCents: number | null | undefined, costCents: number) {
  if (!proposalCents || proposalCents <= 0) return null;
  const cents = proposalCents - costCents;
  return { cents, pct: Math.round((cents / proposalCents) * 100) };
}
