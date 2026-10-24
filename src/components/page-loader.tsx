import { BoltIcon } from "@/components/store/icons";

/**
 * Tela de carregamento entre páginas (usada nos loading.tsx).
 * Aparece com um pequeno atraso (150 ms): se a página abrir rápido, nem chega a piscar.
 * Os segmentos acendem em sequência, como os medidores da loja / bateria carregando.
 */
export function PageLoader({ minHeight = "min-h-[55vh]" }: { minHeight?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex ${minHeight} flex-col items-center justify-center gap-5 motion-safe:animate-[loaderIn_.3s_ease-out_.15s_both]`}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-[28px] text-[#14161A] shadow-[0_14px_32px_-14px_rgba(247,147,30,.8)]">
        <BoltIcon />
      </span>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: 8 }).map((_, i) => (
          <span
            key={i}
            className="h-1.5 w-4 rounded-full bg-[#E5E7EB] motion-safe:animate-[loaderSeg_1.2s_ease-in-out_infinite]"
            style={{ animationDelay: `${i * 0.1}s` }}
          />
        ))}
      </div>
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
