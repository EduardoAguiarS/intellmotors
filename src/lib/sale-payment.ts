/**
 * Forma de pagamento da venda fechada fora do site (0070, 07/12/2026): balcão, WhatsApp, orçamento solar.
 * Sai no recibo. Arquivo puro (servidor e navegador), testado em tests/unit/forma-pagamento.test.ts.
 */
export const PAY_WITH = [
  { id: "pix", label: "Pix", parcelas: false },
  { id: "dinheiro", label: "Dinheiro", parcelas: false },
  { id: "cartao_debito", label: "Cartão de débito", parcelas: false },
  { id: "cartao_credito", label: "Cartão de crédito à vista", parcelas: false },
  { id: "cartao_parcelado", label: "Cartão de crédito parcelado", parcelas: true },
  { id: "boleto", label: "Boleto à vista", parcelas: false },
  { id: "boleto_parcelado", label: "Boleto parcelado", parcelas: true },
  { id: "financiamento", label: "Financiamento", parcelas: true },
  { id: "transferencia", label: "Transferência (TED/DOC)", parcelas: false },
] as const;

export type PayWith = (typeof PAY_WITH)[number]["id"];

export const isPayWith = (v: unknown): v is PayWith => PAY_WITH.some((p) => p.id === v);
export const hasInstallments = (v: string | null | undefined) => PAY_WITH.some((p) => p.id === v && p.parcelas);

/** "Cartão de crédito parcelado em 10x" · "Pix" · null se não houver. */
export function payLabel(v: string | null | undefined, n?: number | null) {
  const p = PAY_WITH.find((x) => x.id === v);
  if (!p) return null;
  return p.parcelas && n && n > 1 ? `${p.label} em ${n}x` : p.label;
}

/** Lê forma + parcelas do formulário (parcelado: de 2 a 48). */
export function readPayment(
  paidWith: string,
  inst: string | number | null | undefined
): { paidWith: PayWith; installments: number } | { error: string } {
  if (!isPayWith(paidWith)) return { error: "Escolha a forma de pagamento." };
  if (!hasInstallments(paidWith)) return { paidWith, installments: 1 };
  const n = Number(inst);
  if (!Number.isInteger(n) || n < 2 || n > 48) return { error: "Parcelas: informe de 2 a 48." };
  return { paidWith, installments: n };
}
