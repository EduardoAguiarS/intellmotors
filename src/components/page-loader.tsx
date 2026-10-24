import { BoltIcon } from "@/components/store/icons";

/**
 * Tela de carregamento em tela cheia (usada nos loading.tsx).
 *
 * O ícone da marca começa em preto e branco e a cor laranja sobe de baixo para cima,
 * como uma bateria carregando; ao completar, dá um pulso com brilho e recomeça.
 * Aparece com 150 ms de atraso: se a página abrir rápido, nem chega a piscar.
 */
export function PageLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-bg/95 backdrop-blur-sm motion-safe:animate-[loaderIn_.25s_ease-out_.15s_both]"
    >
      <div className="relative h-[72px] w-[72px]">
        {/* brilho atrás no momento em que completa */}
        <span
          aria-hidden
          className="absolute inset-0 rounded-[22px] bg-brand opacity-0 blur-xl motion-safe:animate-[boltGlow_1.8s_ease-out_infinite]"
        />
        {/* preto e branco (fica embaixo) */}
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center rounded-[22px] bg-[#1D1D1F] text-[38px] text-white"
        >
          <BoltIcon fill="currentColor" />
        </span>
        {/* colorido: sobe de baixo para cima */}
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center rounded-[22px] bg-brand text-[38px] text-[#14161A] motion-safe:animate-[boltCharge_1.8s_cubic-bezier(.65,0,.35,1)_infinite]"
        >
          <BoltIcon fill="currentColor" />
        </span>
      </div>

      <span className="font-display text-[17px] font-bold tracking-tight text-ink">
        Intell<span className="text-brand">Motors</span>
      </span>
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
