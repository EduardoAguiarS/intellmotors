/** Motivos de ajuste de estoque (aparecem no histórico de movimentações). */
export const ADJUST_REASONS = ["Contagem / inventário", "Avaria", "Perda ou furto", "Correção de cadastro", "Outro"];

export const MOVEMENT_LABEL: Record<string, { label: string; tone: "ok" | "warn" | "bad" | "info" | "neutral" }> = {
  entry: { label: "entrada", tone: "ok" },
  sale: { label: "venda", tone: "bad" },
  manual_sale: { label: "venda manual", tone: "bad" },
  reserve: { label: "reserva", tone: "warn" },
  release: { label: "devolução", tone: "info" },
  adjustment: { label: "ajuste", tone: "neutral" },
  transfer: { label: "transferência", tone: "info" },
};
