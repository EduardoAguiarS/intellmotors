"use client";

import Link from "next/link";

/** Barra do recibo (some na impressão): voltar, mandar pelo WhatsApp e imprimir. */
export function PrintBar({ back, whatsapp }: { back?: string; whatsapp?: string | null }) {
  return (
    <div className="no-print mx-auto mb-4 flex max-w-[110mm] flex-wrap justify-center gap-2 px-3">
      {back && (
        <Link href={back} className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm">
          ← Voltar
        </Link>
      )}
      {whatsapp && (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white">
          Enviar pelo WhatsApp
        </a>
      )}
      <button type="button" onClick={() => window.print()} className="rounded-full bg-black px-4 py-2 text-sm font-semibold text-white">
        🖨️ Imprimir / PDF
      </button>
    </div>
  );
}
