/** Cálculos dos números de gestão dos Relatórios (17/12/2026). Arquivo puro (testado em tests/unit/numeros-gestao.test.ts). */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Mediana (o valor do meio): não se deixa levar por um caso fora da curva, como a média. null sem dados. */
export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Duração em texto curto: "menos de 1 h", "5 h", "2 dias e 3 h", "12 dias". */
export function durationLabel(ms: number | null): string {
  if (ms == null) return "—";
  if (ms < HOUR) return "menos de 1 h";
  if (ms < DAY) return `${Math.round(ms / HOUR)} h`;
  const d = Math.floor(ms / DAY);
  const h = Math.round((ms - d * DAY) / HOUR);
  if (d >= 7 || h === 0) return `${Math.round(ms / DAY)} dia${Math.round(ms / DAY) > 1 ? "s" : ""}`;
  return `${d} dia${d > 1 ? "s" : ""} e ${h} h`;
}

export type StockAgeRow = {
  variant_id: string;
  store_id: string;
  available: number;
  first_in_at: string | null;
  last_sale_at: string | null;
  avg_cost_cents: number | null;
};

/**
 * Estoque parado: com saldo, na loja há mais de `days` dias e sem venda nesse tempo. Produto que chegou há pouco não
 * conta (ainda não teve chance de vender). Ordena do mais parado para o menos.
 */
export function staleStock(rows: StockAgeRow[], now: Date, days = 60) {
  const limit = now.getTime() - days * DAY;
  return rows
    .filter((r) => r.available > 0 && r.first_in_at && new Date(r.first_in_at).getTime() <= limit)
    .filter((r) => !r.last_sale_at || new Date(r.last_sale_at).getTime() <= limit)
    .map((r) => {
      const since = new Date(r.last_sale_at ?? r.first_in_at!).getTime();
      return { ...r, idleDays: Math.floor((now.getTime() - since) / DAY), neverSold: !r.last_sale_at };
    })
    .sort((a, b) => b.idleDays - a.idleDays);
}
