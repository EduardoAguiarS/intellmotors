/**
 * Período dos relatórios em datas de Brasília. Arquivo puro (testado em tests/unit/report-period.test.ts).
 * "de" e "até" são dias inteiros (inclusivos); from/to são os instantes para filtrar no banco.
 */
export const REPORT_PRESETS = [
  { id: "mes", label: "Este mês" },
  { id: "mes-anterior", label: "Mês anterior" },
  { id: "30", label: "30 dias" },
  { id: "90", label: "90 dias" },
  { id: "ano", label: "Este ano" },
] as const;

const dayBR = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }); // 2026-11-24
const isDay = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function reportRange(p: { periodo?: string; de?: string; ate?: string }, now = new Date()) {
  const today = dayBR(now);
  const [y, m] = today.split("-").map(Number);
  let preset: string = p.periodo ?? "mes";
  let de: string;
  let ate = today;
  if (isDay(p.de) && isDay(p.ate) && (p.de as string) <= (p.ate as string)) {
    de = p.de as string;
    ate = p.ate as string;
    preset = "custom";
  } else if (preset === "mes-anterior") {
    de = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    ate = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10);
  } else if (preset === "30" || preset === "90") {
    de = dayBR(new Date(now.getTime() - (Number(preset) - 1) * 86400000));
  } else if (preset === "ano") {
    de = `${y}-01-01`;
  } else {
    preset = "mes";
    de = `${today.slice(0, 7)}-01`;
  }
  return { preset, de, ate, from: new Date(`${de}T00:00:00-03:00`), to: new Date(`${ate}T23:59:59.999-03:00`) };
}
