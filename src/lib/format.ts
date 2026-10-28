/* ---------- datas: SEMPRE no horário de Brasília ----------
 * O servidor da Vercel roda em UTC: `toLocaleString` sem fuso mostrava a hora 3 h adiantada no site publicado
 * (e, em componente de navegador, a data do servidor e a do celular podiam não bater). Use estas funções em vez de
 * `toLocaleString`/`toLocaleDateString` direto. Arquivo puro (servidor e navegador). */

export const TZ = "America/Sao_Paulo";

type DateInput = string | number | Date | null | undefined;
const toDate = (v: DateInput) => (v === null || v === undefined || v === "" ? null : v instanceof Date ? v : new Date(v));

/** "28/10/2026, 07:55" (vazio → fallback) */
export function fmtDateTime(v: DateInput, fallback = "—") {
  const d = toDate(v);
  return d ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: TZ }) : fallback;
}

/** "28/10/2026" */
export function fmtDate(v: DateInput, fallback = "—") {
  const d = toDate(v);
  return d ? d.toLocaleDateString("pt-BR", { timeZone: TZ }) : fallback;
}

/** "28/10, 07:55" (listas: sem o ano) */
export function fmtDayTime(v: DateInput, fallback = "—") {
  const d = toDate(v);
  return d ? d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: TZ }) : fallback;
}

/** Formato livre, mas sempre no horário de Brasília: fmtWith(d, { weekday: "short", hour: "2-digit" }) */
export function fmtWith(v: DateInput, opts: Intl.DateTimeFormatOptions, fallback = "—") {
  const d = toDate(v);
  return d ? d.toLocaleString("pt-BR", { ...opts, timeZone: TZ }) : fallback;
}

/** Centavos → "R$ 4.490,00" */
export function brl(cents: number) {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Centavos → "4.490,00" (para preencher inputs) */
export function centsToInput(cents: number | null | undefined) {
  if (cents == null) return "";
  return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Texto digitado pelo admin → centavos.
 * Aceita "4990", "4.990", "4.990,00", "4990,5", "R$ 4.990,00", "4990.00".
 * Retorna null se vazio e NaN se inválido.
 */
export function parseBRL(v: FormDataEntryValue | null): number | null {
  let s = String(v ?? "").replace(/R\$|\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // "4.990" = quatro mil
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

/**
 * Máscara de dinheiro estilo maquininha: só dígitos, preenchendo da direita.
 * "4" → "0,04" · "499000" → "4.990,00" · "" → "".
 */
export function maskMoney(v: string) {
  const d = v.replace(/\D/g, "");
  if (!d) return "";
  return centsToInput(Number(d.slice(-11))); // "0" → "0,00" (frete grátis)
}

/** Inteiro >= 0. Vazio → valor padrão; inválido → NaN. */
export function parseIntField(v: FormDataEntryValue | null, fallback: number) {
  const s = String(v ?? "").trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

/** "Patinete Elétrico Kugoo G2 Pro 800W" → "patinete-eletrico-kugoo-g2-pro-800w" */
export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
