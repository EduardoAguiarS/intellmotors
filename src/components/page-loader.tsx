import { LogoFill } from "@/components/brand";

/**
 * Tela de carregamento em tela cheia (usada nos loading.tsx).
 *
 * A logo começa em preto e branco e a cor sobe de baixo para cima, como uma bateria carregando;
 * ao completar, dá um pulso com brilho laranja e azul (as cores da logo) e recomeça.
 * Aparece com 150 ms de atraso: se a página abrir rápido, nem chega a piscar.
 * Com "reduzir movimento" ligado no aparelho, mostra a logo colorida parada.
 */
export function PageLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-bg/95 backdrop-blur-sm motion-safe:animate-[loaderIn_.25s_ease-out_.15s_both]"
    >
      <div className="relative">
        {/* brilho atrás no momento em que completa */}
        <span
          aria-hidden
          className="absolute inset-x-4 inset-y-2 rounded-full bg-gradient-to-r from-brand to-blue opacity-0 blur-2xl motion-safe:animate-[boltGlow_1.8s_ease-out_infinite]"
        />
        <LogoFill colorClassName="motion-safe:animate-[boltCharge_1.8s_cubic-bezier(.65,0,.35,1)_infinite]" />
      </div>
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
