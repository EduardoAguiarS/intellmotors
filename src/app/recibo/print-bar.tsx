"use client";

import Link from "next/link";

/** Barra do recibo (some na impressão). */
export function PrintBar({ back }: { back: string }) {
  return (
    <div className="no-print mx-auto mb-4 flex w-[80mm] justify-between gap-2">
      <Link href={back} className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm">
        ← Voltar
      </Link>
      <button type="button" onClick={() => window.print()} className="rounded-full bg-black px-4 py-2 text-sm font-semibold text-white">
        🖨️ Imprimir / PDF
      </button>
    </div>
  );
}
