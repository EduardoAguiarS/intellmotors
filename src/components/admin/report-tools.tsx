"use client";

import { btn } from "./ui";

/**
 * Relatórios (07/12/2026): imprimir só os indicadores e as tabelas (sem menu, filtros e botões) e exportar uma
 * planilha (CSV com ; e acentos, abre direto no Excel). Lê o que está na tela dentro de #relatorio:
 * [data-report-kpi] e [data-report-table].
 */
const PRINT = [
  "@media print {",
  "  @page { size: A4; margin: 12mm; }",
  "  body * { visibility: hidden !important; }",
  "  #relatorio, #relatorio * { visibility: visible !important; }",
  "  #relatorio { position: absolute; left: 0; top: 0; width: 100%; }",
  "  #relatorio .grid:has([data-report-table]) { display: block !important; }",
  "  #relatorio [data-report-table] { break-inside: avoid; margin-bottom: 10px; }",
  "  #relatorio [data-report-kpi] { break-inside: avoid; }",
  "  #relatorio table { font-size: 11px; }",
  "}",
].join("\n");

const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function exportCsv(name: string) {
  const root = document.getElementById("relatorio");
  if (!root) return;
  const lines: string[] = [q(name), ""];
  const kpis = [...root.querySelectorAll<HTMLElement>("[data-report-kpi]")];
  if (kpis.length) {
    lines.push(q("Indicadores"));
    for (const k of kpis) lines.push([q(k.dataset.reportKpi ?? ""), q(clean(k.querySelector("b")?.innerText ?? ""))].join(";"));
    lines.push("");
  }
  for (const box of root.querySelectorAll<HTMLElement>("[data-report-table]")) {
    lines.push(q(box.dataset.reportTable ?? ""));
    const rows = box.querySelectorAll("tr");
    if (!rows.length) lines.push(q("Sem dados no período."));
    for (const tr of rows) lines.push([...tr.querySelectorAll<HTMLElement>("th, td")].map((c) => q(clean(c.innerText))).join(";"));
    lines.push("");
  }
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "-").replace(/-+/g, "-").toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function ReportTools({ title }: { title: string }) {
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <style>{PRINT}</style>
      <button type="button" onClick={() => window.print()} className={btn("default", "sm")}>
        🖨️ Imprimir ou salvar PDF
      </button>
      <button type="button" onClick={() => exportCsv(title)} className={btn("default", "sm")}>
        ⬇️ Exportar planilha
      </button>
    </div>
  );
}
