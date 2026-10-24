/** Chamados de suporte: rótulos. Arquivo puro (servidor e navegador). */

export type TicketType = "question" | "maintenance" | "warranty" | "other";
export type TicketStatus = "open" | "in_progress" | "resolved";

export const TICKET_TYPE: Record<TicketType, { label: string; icon: string; hint: string }> = {
  maintenance: { label: "Manutenção / conserto", icon: "🔧", hint: "Barulho, falha, revisão, troca de peça." },
  warranty: { label: "Garantia", icon: "🛡️", hint: "Defeito dentro dos 12 meses de garantia." },
  question: { label: "Dúvida", icon: "💬", hint: "Sobre um produto, pedido ou entrega." },
  other: { label: "Outro assunto", icon: "✉️", hint: "Qualquer outra coisa." },
};

export const TICKET_STATUS: Record<TicketStatus, { label: string; tone: "warn" | "info" | "ok" }> = {
  open: { label: "Aberto", tone: "warn" },
  in_progress: { label: "Em atendimento", tone: "info" },
  resolved: { label: "Resolvido", tone: "ok" },
};

export const MAX_TICKET_PHOTOS = 4;
