/** Chamados de suporte: rótulos. Arquivo puro (servidor e navegador). */
import { fmtWith } from "@/lib/format";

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
/** Fotos por mensagem da conversa. */
export const MAX_MESSAGE_PHOTOS = 4;
/** Tamanho máximo da foto ORIGINAL (antes da otimização, que reduz para ~200–400 KB). */
export const MAX_SUPPORT_PHOTO_BYTES = 20 * 1024 * 1024;

/** Pasta das fotos da conversa: dentro da pasta de quem envia (as regras do bucket exigem isso). */
export const supportPhotoPrefix = (userId: string, ticketId: string) => `${userId}/chamados/${ticketId}/`;

/** Lê os caminhos das fotos enviados no formulário, aceitando só os da pasta esperada. */
export function readMessagePhotos(fd: FormData, prefix: string) {
  return fd
    .getAll("attachments")
    .map(String)
    .filter((p) => p.startsWith(prefix) && !p.includes(".."))
    .slice(0, MAX_MESSAGE_PHOTOS);
}

/* ---------- prazo de resposta ---------- */

/** Prazo para a equipe responder um chamado (horas corridas). Para mudar a regra, é aqui. */
export const SLA_HOURS = 24;
/** A partir de quanto tempo restante o chamado aparece como "vence logo" no painel. */
export const SLA_WARN_HOURS = 6;

/** Data-limite da resposta, a partir de quando o chamado começou a esperar a equipe. */
export function slaDeadline(awaitingSince: string | null | undefined): Date | null {
  if (!awaitingSince) return null;
  return new Date(new Date(awaitingSince).getTime() + SLA_HOURS * 3600_000);
}

export type SlaState = { level: "ok" | "warn" | "late"; label: string; msLeft: number };

/** Situação do prazo para o painel: "faltam 5 h", "vence em 40 min", "atrasado 2 h". */
export function slaState(awaitingSince: string | null | undefined, now = Date.now()): SlaState | null {
  const d = slaDeadline(awaitingSince);
  if (!d) return null;
  const ms = d.getTime() - now;
  const fmt = (m: number) => {
    const min = Math.max(1, Math.round(Math.abs(m) / 60000));
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    const r = min % 60;
    return r && h < 6 ? `${h} h ${r} min` : `${h} h`;
  };
  if (ms <= 0) return { level: "late", label: `Atrasado ${fmt(ms)}`, msLeft: ms };
  if (ms <= SLA_WARN_HOURS * 3600_000) return { level: "warn", label: `Vence em ${fmt(ms)}`, msLeft: ms };
  return { level: "ok", label: `Faltam ${fmt(ms)}`, msLeft: ms };
}

/** "hoje às 15:40", "amanhã às 09:10", "sáb., 26/10 às 13:00" (para o cliente; horário e "hoje" de Brasília). */
export function friendlyDeadline(d: Date, now = new Date()) {
  const time = fmtWith(d, { hour: "2-digit", minute: "2-digit" });
  const day = (x: Date) => fmtWith(x, { day: "2-digit", month: "2-digit", year: "numeric" });
  const tomorrow = new Date(now.getTime() + 86400_000);
  if (day(d) === day(now)) return `hoje às ${time}`;
  if (day(d) === day(tomorrow)) return `amanhã às ${time}`;
  return `${fmtWith(d, { weekday: "short", day: "2-digit", month: "2-digit" })} às ${time}`;
}
