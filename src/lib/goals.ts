/**
 * Metas do mês (0065): mês corrente no horário de Brasília, ritmo e previsão de fechamento.
 * Arquivo puro (testado em tests/unit/metas.test.ts).
 */
const TZ = "America/Sao_Paulo";

export function monthInfo(now = new Date()) {
  const ymd = now.toLocaleDateString("sv-SE", { timeZone: TZ }); // 2026-11-25
  const [y, m, d] = ymd.split("-").map(Number);
  return {
    start: new Date(`${ymd.slice(0, 7)}-01T00:00:00-03:00`),
    day: d,
    daysInMonth: new Date(Date.UTC(y, m, 0)).getUTCDate(),
    label: now.toLocaleDateString("pt-BR", { timeZone: TZ, month: "long" }),
  };
}

/** Vendido x meta: % atingido, quanto falta, quanto por dia (contando hoje) e a previsão pelo ritmo do mês. */
export function goalProgress(sold: number, goal: number | null, now = new Date()) {
  const { day, daysInMonth } = monthInfo(now);
  const projected = Math.round((sold / day) * daysInMonth);
  const daysLeft = daysInMonth - day + 1;
  if (!goal) return { goal: null, pct: null, projected, remaining: null, perDay: null, daysLeft, onTrack: null };
  const remaining = Math.max(goal - sold, 0);
  return { goal, pct: sold / goal, projected, remaining, perDay: Math.ceil(remaining / daysLeft), daysLeft, onTrack: projected >= goal };
}
