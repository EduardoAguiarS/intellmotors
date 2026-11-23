/*
 * Agenda (ROADMAP B4). Arquivo puro (servidor e navegador). Dias no fuso de Brasília (TZ de format.ts).
 * "Chave do dia" = "AAAA-MM-DD" em Brasília. Brasil sem horário de verão desde 2019: -03:00 fixo.
 */
import { TZ } from "@/lib/format";

export type AppointmentKind = "visita" | "instalacao" | "manutencao" | "homologacao";
export type AppointmentStatus = "agendado" | "em_andamento" | "concluido" | "cancelado";

export const KINDS: Record<AppointmentKind, { label: string; icon: string; cls: string }> = {
  visita: { label: "Visita técnica", icon: "🔎", cls: "bg-sky-50 text-sky-950 ring-sky-200" },
  instalacao: { label: "Instalação", icon: "☀️", cls: "bg-amber-50 text-amber-950 ring-amber-200" },
  manutencao: { label: "Manutenção", icon: "🧽", cls: "bg-emerald-50 text-emerald-950 ring-emerald-200" },
  homologacao: { label: "Homologação", icon: "📋", cls: "bg-violet-50 text-violet-950 ring-violet-200" },
};

export const STATUS: Record<AppointmentStatus, { label: string; tone: "info" | "warn" | "ok" | "neutral" }> = {
  agendado: { label: "Agendado", tone: "info" },
  em_andamento: { label: "Em andamento", tone: "warn" },
  concluido: { label: "Concluído", tone: "ok" },
  cancelado: { label: "Cancelado", tone: "neutral" },
};

export const DURATIONS = [1, 2, 3, 4, 6, 8] as const;

const OFFSET = "-03:00";
const noon = (key: string) => new Date(`${key}T12:00:00${OFFSET}`);

/** Chave do dia em Brasília. */
export const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });

export function addDays(key: string, n: number): string {
  const d = noon(key);
  d.setUTCDate(d.getUTCDate() + n);
  return dayKey(d);
}

/** Segunda-feira da semana do dia. */
export function weekStart(key: string): string {
  const dow = (noon(key).getUTCDay() + 6) % 7; // 0 = segunda
  return addDays(key, -dow);
}

/** Mesmo dia 15 do mês anterior/seguinte (para navegar de mês em mês). */
export function shiftMonth(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 15, 15));
  return dayKey(d);
}

/** 42 dias (6 semanas) que cobrem o mês do dia, começando na segunda. */
export function monthGrid(key: string): string[] {
  const first = weekStart(`${key.slice(0, 7)}-01`);
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

/** Início (00:00 do 1º dia) e fim (00:00 do dia seguinte ao último), em Brasília. */
export function rangeOf(keys: string[]): { start: Date; end: Date } {
  return { start: new Date(`${keys[0]}T00:00:00${OFFSET}`), end: new Date(`${addDays(keys[keys.length - 1], 1)}T00:00:00${OFFSET}`) };
}

/** Valor de <input type="datetime-local"> (horário de Brasília) → Date. */
export function fromLocalInput(v: string | null | undefined): Date | null {
  const s = String(v ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const d = new Date(`${s}:00${OFFSET}`);
  return Number.isNaN(+d) ? null : d;
}

/** Date → valor para <input type="datetime-local"> no horário de Brasília. */
export function toLocalInput(d: Date): string {
  const hm = d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
  return `${dayKey(d)}T${hm}`;
}

/** "seg., 24/11" */
export const dayLabel = (key: string) =>
  noon(key).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: TZ });

/** "08:00" */
export const hourLabel = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

/** Duração mais próxima da lista (em horas) entre início e fim. */
export function durationOf(start: Date, end: Date): number {
  const h = (+end - +start) / 3600_000;
  return DURATIONS.reduce((best, x) => (Math.abs(x - h) < Math.abs(best - h) ? x : best), DURATIONS[1]);
}
