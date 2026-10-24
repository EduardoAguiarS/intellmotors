import { getOwner } from "@/lib/settings";
import { OwnerSeal } from "./owner-seal";

/*
 * "Escolha do Binho": foto, nome e Instagram vêm de Painel → Configurações (getOwner, cacheado por request).
 * São componentes de servidor; não importe este arquivo em componentes "use client"
 * (para a prévia do painel, use OwnerSeal direto).
 */

/** Só o selo (com a foto do dono no meio). */
export async function BinhoSeal({ size = 40, detailed }: { size?: number; detailed?: boolean }) {
  const owner = await getOwner();
  return <OwnerSeal photo={owner.photo} name={owner.name} size={size} detailed={detailed} />;
}

/** Selo pequeno no card do produto. */
export async function BinhoPickBadge() {
  const owner = await getOwner();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-white/95 py-0.5 pl-0.5 pr-2.5 text-[11.5px] font-semibold text-ink shadow-[0_4px_14px_-6px_rgba(20,22,26,.35)]">
      <OwnerSeal photo={owner.photo} name={owner.name} size={26} />
      Escolha do {owner.name}
    </span>
  );
}

/** Bloco na página do produto: selo, nome, @ do Instagram e a frase dele. */
export async function BinhoNote({ note }: { note: string | null }) {
  const owner = await getOwner();
  return (
    <div className="mt-4 rounded-[20px] border border-[#F2C25A]/50 bg-[#FFF8E6] p-4">
      <div className="flex items-center gap-3">
        <OwnerSeal photo={owner.photo} name={owner.name} size={68} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold uppercase tracking-wide text-[#8C5508]">Escolha do {owner.name}</p>
          <a
            href={owner.instagram}
            target="_blank"
            rel="noopener"
            className="block truncate text-[13px] text-muted transition hover:text-ink"
          >
            {owner.handle}
          </a>
        </div>
        <a
          href={owner.instagram}
          target="_blank"
          rel="noopener"
          className="shrink-0 rounded-full bg-ink px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-brand"
        >
          Seguir
        </a>
      </div>
      {note && (
        <blockquote className="mt-3 text-[15px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">“{note}”</blockquote>
      )}
    </div>
  );
}
