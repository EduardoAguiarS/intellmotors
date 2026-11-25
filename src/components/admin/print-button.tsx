"use client";

/** Abre a impressão do navegador (dá para "Salvar como PDF"). */
export function PrintButton({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      🖨️ Imprimir / PDF
    </button>
  );
}
