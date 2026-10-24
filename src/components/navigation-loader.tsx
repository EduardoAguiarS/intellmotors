"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { BoltIcon } from "@/components/store/icons";

/*
 * Carregamento entre páginas, controlado por nós (e não pelo loading.tsx do Next, que some no
 * instante em que a página chega e por isso "piscava").
 *
 * - Carregou em menos de SHOW_AFTER: não aparece nada (a página atual fica até a próxima chegar).
 * - Se apareceu, fica no mínimo MIN_VISIBLE (sem piscar).
 * - A carga do raio acompanha o carregamento: sobe enquanto espera (desacelerando perto do fim),
 *   e quando a página chega completa até o topo, no tempo que faltar para o mínimo. Rápido = enche
 *   rápido; demorado = sobe devagar. Ao completar, pulso de energia e some.
 */

const SHOW_AFTER = 250; // ms
const MIN_VISIBLE = 1000; // ms
const MAX_WAIT = 15000; // segurança: nunca fica preso na tela

type Phase = "idle" | "pending" | "shown" | "finishing";

export function NavigationLoader() {
  const pathname = usePathname();
  const search = useSearchParams();
  const routeKey = `${pathname}?${search.toString()}`;

  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);
  const [charged, setCharged] = useState(false);
  const [p, setP] = useState(0); // 0..1, quanto do raio está colorido
  const [dur, setDur] = useState(200); // duração da transição da carga (ms)

  const phase = useRef<Phase>("idle");
  const shownAt = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastKey = useRef(routeKey);

  const clearAll = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (ticker.current) clearInterval(ticker.current);
    ticker.current = null;
  }, []);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  const reset = useCallback(() => {
    clearAll();
    phase.current = "idle";
    setVisible(false);
    setFading(false);
    setCharged(false);
    setP(0);
  }, [clearAll]);

  const show = useCallback(() => {
    phase.current = "shown";
    shownAt.current = Date.now();
    setDur(200);
    setP(0.08);
    setVisible(true);
    // enquanto espera: sobe rápido no começo e desacelera perto de 90%
    ticker.current = setInterval(() => setP((v) => v + (0.9 - v) * 0.07), 120);
  }, []);

  const start = useCallback(() => {
    if (phase.current !== "idle") return;
    phase.current = "pending";
    later(() => phase.current === "pending" && show(), SHOW_AFTER);
    later(reset, MAX_WAIT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, reset]);

  const finish = useCallback(() => {
    if (phase.current === "pending") return reset(); // chegou rápido: nunca apareceu
    if (phase.current !== "shown") return;
    phase.current = "finishing";
    if (ticker.current) clearInterval(ticker.current);
    ticker.current = null;
    // completa a carga no tempo que falta para o mínimo (nunca menos que 280 ms)
    const remaining = Math.max(MIN_VISIBLE - (Date.now() - shownAt.current), 280);
    setDur(remaining);
    setP(1);
    later(() => setCharged(true), remaining);
    later(() => setFading(true), remaining + 260);
    later(reset, remaining + 520);
  }, [reset]);

  // fim da navegação: a rota (caminho ou busca) mudou
  useEffect(() => {
    if (routeKey === lastKey.current) return;
    lastKey.current = routeKey;
    finish();
  }, [routeKey, finish]);

  // começo da navegação: clique em link interno, busca por formulário (GET) ou voltar/avançar
  useEffect(() => {
    const here = () => `${location.pathname}${location.search}`;

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (`${url.pathname}${url.search}` === here()) return; // mesma página (ou só #âncora)
      if (url.pathname.startsWith("/auth/") || url.pathname.includes("/exportar")) return; // não é tela
      start();
    };

    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      // só busca/filtro (GET); formulários de ação já mostram "Salvando…" no botão
      if (e.defaultPrevented || (form.getAttribute("method") ?? "get").toLowerCase() !== "get" || form.getAttribute("action")?.startsWith("javascript")) return;
      start();
    };

    const onPop = () => start();

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [start]);

  useEffect(() => clearAll, [clearAll]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-bg/95 backdrop-blur-sm transition-opacity duration-200 ${
        fading ? "opacity-0" : "opacity-100 motion-safe:animate-[loaderIn_.2s_ease-out]"
      }`}
    >
      <div className={`relative h-[72px] w-[72px] transition-transform duration-200 ${charged ? "scale-[1.08]" : ""}`}>
        {/* brilho no momento em que completa */}
        <span
          aria-hidden
          className={`absolute inset-0 rounded-[22px] bg-brand blur-xl transition-all duration-300 ${charged ? "scale-125 opacity-60" : "scale-75 opacity-0"}`}
        />
        {/* preto e branco (embaixo) */}
        <span aria-hidden className="absolute inset-0 flex items-center justify-center rounded-[22px] bg-[#1D1D1F] text-[38px] text-white">
          <BoltIcon fill="currentColor" />
        </span>
        {/* colorido: sobe conforme o carregamento */}
        <span
          aria-hidden
          className="absolute inset-0 flex items-center justify-center rounded-[22px] bg-brand text-[38px] text-[#14161A]"
          style={{
            clipPath: `inset(${((1 - p) * 100).toFixed(1)}% 0 0 0)`,
            transition: `clip-path ${dur}ms ${dur > 250 ? "cubic-bezier(.3,.7,.3,1)" : "linear"}`,
          }}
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
