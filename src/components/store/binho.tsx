import { OWNER } from "@/lib/store";

/**
 * Foto do Binho em círculo. A foto de perfil dele tem moldura e texto embaixo,
 * então ampliamos um pouco focando no rosto (parte de cima).
 */
export function BinhoAvatar({ size = 40, ring = false }: { size?: number; ring?: boolean }) {
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-full bg-[#E9ECF0] ${
        ring ? "ring-2 ring-brand ring-offset-2 ring-offset-white" : ""
      }`}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={OWNER.photo}
        alt={OWNER.name}
        width={size}
        height={size}
        loading="lazy"
        className="h-full w-full origin-[50%_30%] scale-[1.5] object-cover object-[50%_28%]"
      />
    </span>
  );
}

/** Selo pequeno no card do produto. */
export function BinhoPickBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 py-0.5 pl-0.5 pr-2.5 text-[11.5px] font-semibold text-ink shadow-[0_4px_14px_-6px_rgba(20,22,26,.35)]">
      <BinhoAvatar size={22} />
      Escolha do Binho
    </span>
  );
}

/** Bloco na página do produto: foto, selo, @ do Instagram e a frase dele. */
export function BinhoNote({ note }: { note: string | null }) {
  return (
    <div className="mt-4 rounded-[20px] border border-brand/25 bg-brand-50 p-4">
      <div className="flex items-center gap-3">
        <BinhoAvatar size={48} ring />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-[13px] font-semibold text-brand-700">
            <span aria-hidden>★</span> Escolha do {OWNER.name}
          </p>
          <a
            href={OWNER.instagram}
            target="_blank"
            rel="noopener"
            className="block truncate text-[13px] text-muted transition hover:text-ink"
          >
            {OWNER.handle}
          </a>
        </div>
        <a
          href={OWNER.instagram}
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
