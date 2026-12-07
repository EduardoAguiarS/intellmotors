/**
 * Comissão e mês de referência (0069). Arquivo puro (servidor e navegador), testado em tests/unit/comissao.test.ts.
 */
const TZ = "America/Sao_Paulo";

export type Comp = { commission_mob_bp: number; commission_sol_bp: number; min_kind: string; min_value: number };
/** count = todas as vendas; mobCount/solCount = por área (07/12/2026). */
export type Sales = { mobCents: number; solCents: number; count: number; mobCount?: number; solCount?: number };

/**
 * Comissão do mês: % por área (pontos-base) sobre as vendas da pessoa; só libera depois do mínimo
 * (número de vendas ou valor vendido). potential = quanto seria se batesse o mínimo.
 */
export function commissionOf(s: Sales, c: Comp | null) {
  if (!c) return { reached: true, missing: null as null | { kind: "count" | "value"; value: number }, cents: 0, potential: 0 };
  const total = s.mobCents + s.solCents;
  const potential = Math.round((s.mobCents * c.commission_mob_bp + s.solCents * c.commission_sol_bp) / 10000);
  const reached = c.min_kind === "count" ? s.count >= c.min_value : c.min_kind === "value" ? total >= c.min_value : true;
  const missing = reached
    ? null
    : c.min_kind === "count"
      ? { kind: "count" as const, value: c.min_value - s.count }
      : { kind: "value" as const, value: c.min_value - total };
  return { reached, missing, cents: reached ? potential : 0, potential };
}

/** "2,5" → 250 pontos-base. Vazio = 0. Inválido ou acima de 100% = null. */
export function pctToBp(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (!t) return 0;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const bp = Math.round(Number(t) * 100);
  return bp <= 10000 ? bp : null;
}

export const bpToPct = (bp: number) => (bp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** Mês "AAAA-MM" no horário de Brasília (padrão: o mês atual; mês futuro vira o atual). */
export function monthRange(ym?: string) {
  const cur = new Date().toLocaleDateString("sv-SE", { timeZone: TZ }).slice(0, 7);
  const key = ym && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym) && ym <= cur ? ym : cur;
  const start = new Date(`${key}-01T00:00:00-03:00`);
  const end = new Date(`${shiftMonth(key, 1)}-01T00:00:00-03:00`);
  const label = new Date(`${key}-15T12:00:00-03:00`).toLocaleDateString("pt-BR", { timeZone: TZ, month: "long", year: "numeric" });
  return { ym: key, start, end, label, current: key === cur };
}

export function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
