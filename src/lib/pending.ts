/**
 * Pendências do cadastro (17/12/2026, ROADMAP "Decisões de 17/12", item 1): o produto é cadastrado com foto antes de a
 * loja fechar preço, estoque e custo. Esta função diz o que ainda falta em cada produto, para o filtro "Pendentes" e
 * para a tela "Revisar preços e estoque". Arquivo puro, testado em tests/unit/pendencias.test.ts.
 */

export type PendingReason = "preço" | "foto" | "estoque" | "custo";

export type PendingInput = {
  /** kit "só orçamento": pode ficar sem preço no site ("Sob consulta") e não tem estoque próprio */
  quoteOnly: boolean;
  hasPhoto: boolean;
  variants: {
    id: string;
    active: boolean | null;
    price_cents: number;
    /** saldo físico na(s) loja(s) que a pessoa está vendo */
    stock: number;
  }[];
  /** variações que nunca tiveram movimentação de estoque (estoque ainda não lançado) */
  neverStocked: Set<string>;
  /** variações com saldo e sem custo médio; null = a pessoa não vê custo (não conta como pendência) */
  costMissing: Set<string> | null;
};

export function pendingOf(p: PendingInput): PendingReason[] {
  const active = p.variants.filter((v) => v.active !== false);
  const out: PendingReason[] = [];
  // kit "só orçamento": sem estoque próprio (a disponibilidade vem das peças) e pode ficar "Sob consulta"; só a foto conta
  if (p.quoteOnly) return p.hasPhoto ? [] : ["foto"];
  if (active.some((v) => v.price_cents === 0)) out.push("preço");
  if (!p.hasPhoto) out.push("foto");
  if (active.length > 0 && active.every((v) => v.stock <= 0 && p.neverStocked.has(v.id))) out.push("estoque");
  if (p.costMissing && active.some((v) => v.stock > 0 && p.costMissing!.has(v.id))) out.push("custo");
  return out;
}

/** "Falta: preço, foto e estoque" */
export function pendingLabel(reasons: PendingReason[]): string {
  if (!reasons.length) return "";
  const list = reasons.length === 1 ? reasons[0] : `${reasons.slice(0, -1).join(", ")} e ${reasons[reasons.length - 1]}`;
  return `Falta: ${list}`;
}
