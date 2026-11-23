"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { SiteArea } from "@/lib/products";

const COOKIE = "area";
const readCookie = () => (document.cookie.match(/(?:^|; )area=([^;]*)/)?.[1] === "solar" ? "solar" : "mobilidade");
const writeCookie = (a: SiteArea) => {
  document.cookie = `${COOKIE}=${a}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
};
const HOME: Record<SiteArea, string> = { solar: "/energia-solar", mobilidade: "/" };
const LOOK: Record<SiteArea, { icon: string; name: string; bar: string }> = {
  solar: { icon: "☀️", name: "Energia solar", bar: "bg-[#FFB547]" },
  mobilidade: { icon: "🛵", name: "Mobilidade elétrica", bar: "bg-[#0A84FF]" },
};
/** a camada de transição fica pelo menos este tempo (não "pisca" quando a troca é rápida) */
const MIN_MS = 500;
/** dica "Novo: troque aqui…" aparece uma vez só por aparelho */
const HINT_KEY = "intell_area_hint";
const markHintSeen = () => {
  try {
    localStorage.setItem(HINT_KEY, "1");
  } catch {}
};

/** Garante a área certa ao abrir uma página de uma área por link direto (ex.: um kit solar). */
export function useAreaCookie(area: SiteArea) {
  const router = useRouter();
  useEffect(() => {
    if (readCookie() !== area) {
      writeCookie(area);
      router.refresh();
    }
  }, [area, router]);
}

/** Garante a área desta página (ex.: /energia-solar → solar; home de mobilidade → mobilidade). */
export function AreaSync({ area }: { area: SiteArea }) {
  useAreaCookie(area);
  return null;
}

/**
 * Chave [☀️ Energia solar | 🛵 Mobilidade] (ROADMAP A2): a pílula desliza, aparece uma camada com o ícone e o nome da área
 * enquanto a página nova carrega (some quando está pronta, no mínimo meio segundo) e as duas homes já ficam pré-carregadas.
 */
export function AreaSwitch({ area, className = "" }: { area: SiteArea; className?: string }) {
  const router = useRouter();
  const [cur, setCur] = useState<SiteArea>(area);
  const [target, setTarget] = useState<SiteArea | null>(null);
  const [pending, start] = useTransition();
  const startedAt = useRef(0);
  const [hint, setHint] = useState(false);

  // dica da chave: espera não haver janela aberta (primeira visita, loja) e some sozinha em 8 s
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(HINT_KEY) === "1";
    } catch {}
    if (seen) return;
    let show: ReturnType<typeof setTimeout> | undefined;
    const poll = setInterval(() => {
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      clearInterval(poll);
      show = setTimeout(() => setHint(true), 1200);
    }, 800);
    return () => {
      clearInterval(poll);
      if (show) clearTimeout(show);
    };
  }, []);
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => {
      setHint(false);
      markHintSeen();
    }, 8000);
    return () => clearTimeout(t);
  }, [hint]);

  useEffect(() => setCur(area), [area]);
  // pré-carrega as duas homes: o toque já encontra boa parte pronta
  useEffect(() => {
    router.prefetch(HOME.solar);
    router.prefetch(HOME.mobilidade);
  }, [router]);
  // fecha a camada quando a página nova está pronta (respeitando o tempo mínimo)
  useEffect(() => {
    if (pending || !target) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - startedAt.current));
    const t = setTimeout(() => setTarget(null), wait);
    return () => clearTimeout(t);
  }, [pending, target]);

  const go = (a: SiteArea) => {
    if (a === cur || target) return;
    setHint(false);
    markHintSeen();
    setCur(a);
    setTarget(a);
    startedAt.current = Date.now();
    writeCookie(a);
    start(() => {
      router.push(HOME[a]);
      router.refresh(); // o topo (menu, cor, WhatsApp) não é montado de novo numa navegação interna
    });
  };

  const solar = cur === "solar";
  return (
    <>
      <div
        role="tablist"
        aria-label="Área do site"
        aria-busy={!!target}
        className={`relative grid shrink-0 grid-cols-2 rounded-full bg-black/[.06] p-1 text-[12.5px] font-semibold sm:text-[13px] ${className}`}
      >
        <span
          aria-hidden
          className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full shadow-[0_6px_16px_-8px_rgba(20,22,26,.5)] transition-[transform,background-color] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
            solar ? "translate-x-0 bg-[#FFB547]" : "translate-x-full bg-[#0A84FF]"
          }`}
        />
        {(["solar", "mobilidade"] as const).map((a) => {
          const on = cur === a;
          return (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={on}
              disabled={!!target}
              onClick={() => go(a)}
              className={`relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 transition-colors disabled:cursor-wait ${
                on ? (a === "solar" ? "text-[#14161A]" : "text-white") : "text-ink/65 hover:text-ink"
              }`}
            >
              {a === "solar" ? "☀️ Energia solar" : "🛵 Mobilidade"}
            </button>
          );
        })}
        {hint && (
          <span className="absolute left-1/2 top-full z-50 mt-3 w-[250px] -translate-x-1/2">
            <span role="note" className="relative block rounded-2xl bg-[#14161A] px-4 py-3 text-left text-[13px] font-normal leading-snug text-white shadow-[0_18px_40px_-16px_rgba(20,22,26,.6)] motion-safe:animate-[heroIn_.3s_ease-out]">
              <span aria-hidden className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-[#14161A]" />
              <b className="text-[#FFB547]">Novo:</b> toque aqui para trocar entre energia solar e mobilidade elétrica.
              <button
                type="button"
                onClick={() => {
                  setHint(false);
                  markHintSeen();
                }}
                className="mt-2 block font-semibold text-white/90 underline-offset-2 hover:underline"
              >
                Entendi
              </button>
            </span>
          </span>
        )}
      </div>

      {/* camada de transição: deixa claro que a troca está acontecendo */}
      {target && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-white/75 backdrop-blur-sm motion-safe:animate-[heroIn_.2s_ease-out]"
        >
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="text-[56px] leading-none motion-safe:animate-[heroIn_.35s_ease-out]">{LOOK[target].icon}</span>
            <b className="font-display text-[22px] font-semibold text-ink">{LOOK[target].name}</b>
            <span className="relative block h-1.5 w-40 overflow-hidden rounded-full bg-black/10">
              <span className={`absolute inset-y-0 left-0 w-1/2 rounded-full ${LOOK[target].bar} motion-safe:animate-[areaBar_1s_ease-in-out_infinite]`} />
            </span>
            <span className="sr-only">Abrindo {LOOK[target].name}…</span>
          </div>
        </div>
      )}
    </>
  );
}
