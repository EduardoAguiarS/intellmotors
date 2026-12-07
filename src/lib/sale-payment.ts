/**
 * Forma de pagamento da venda fechada fora do site (0070, 07/12/2026): balcão, WhatsApp, orçamento solar.
 * Parcelas sempre visíveis, começando em "À vista" (pedido de 07/12). Arquivo puro, testado em
 * tests/unit/forma-pagamento.test.ts. cartao_parcelado e boleto_parcelado ficam só para vendas antigas (escondidos).
 */
export const PAY_WITH = [
  { id: "pix", label: "Pix", parcelas: false, hidden: false },
  { id: "dinheiro", label: "Dinheiro", parcelas: false, hidden: false },
  { id: "cartao_debito", label: "Cartão de débito", parcelas: false, hidden: false },
  { id: "cartao_credito", label: "Cartão de crédito", parcelas: true, hidden: false },
  { id: "boleto", label: "Boleto", parcelas: true, hidden: false },
  { id: "financiamento", label: "Financiamento", parcelas: true, hidden: false },
  { id: "transferencia", label: "Transferência (TED/DOC)", parcelas: false, hidden: false },
  { id: "cartao_parcelado", label: "Cartão de crédito", parcelas: true, hidden: true },
  { id: "boleto_parcelado", label: "Boleto", parcelas: true, hidden: true },
] as const;

export type PayWith = (typeof PAY_WITH)[number]["id"];

export const isPayWith = (v: unknown): v is PayWith => PAY_WITH.some((p) => p.id === v);
export const hasInstallments = (v: string | null | undefined) => PAY_WITH.some((p) => p.id === v && p.parcelas);

/** "Cartão de crédito em 10x" · "Cartão de crédito à vista" · "Pix" · null se não houver. */
export function payLabel(v: string | null | undefined, n?: number | null) {
  const p = PAY_WITH.find((x) => x.id === v);
  if (!p) return null;
  if (!p.parcelas) return p.label;
  if (n && n > 1) return `${p.label} em ${n}x`;
  return p.id === "financiamento" ? p.label : `${p.label} à vista`;
}

/** Lê forma + parcelas do formulário. Parcelas: 1 (à vista) a 48; formas sem parcela ficam sempre em 1. */
export function readPayment(
  paidWith: string,
  inst: string | number | null | undefined
): { paidWith: PayWith; installments: number } | { error: string } {
  if (!isPayWith(paidWith)) return { error: "Escolha a forma de pagamento." };
  if (!hasInstallments(paidWith)) return { paidWith, installments: 1 };
  const n = inst === "" || inst == null ? 1 : Number(inst);
  if (!Number.isInteger(n) || n < 1 || n > 48) return { error: "Parcelas: de à vista até 48x." };
  return { paidWith, installments: n };
}
