"use client";
import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import type { SiteArea } from "@/lib/products";

const COOKIE = "area";
const readCookie = () => (document.cookie.match(/(?:^|; )area=([^;]*)/)?.[1] === "solar" ? "solar" : "mobilidade");
const writeCookie = (a: SiteArea) => {
  document.cookie = COOKIE + "=" + a + "; path=/; max-age=" + 60 * 60 * 24 * 365 + "; samesite=lax";
};
const HOME: Record<SiteArea, string> = { solar: "/energia-solar", mobilidade: "/" };
const NAME: Record<SiteArea, string> = { solar: "Energia solar", mobilidade: "Mobilidade elétrica" };
/** a figura fica montada pelo menos este tempo (a montagem completa e não "pisca" quando a troca é rápida) */
const MIN_MS = 900;
/** tempo da desmontagem (as peças saem e a cor some) */
const OUT_MS = 600;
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

/* ------------------------------------------------------------------------------------------------------------------
 * Troca de área em tela cheia (sem texto): uma figura geométrica se MONTA no centro enquanto a página nova carrega e se
 * DESMONTA quando ela fica pronta. Solar: sol de 12 raios triangulares + núcleo. Mobilidade: raio de duas peças que se
 * encaixam (e se abrem na saída), com faíscas. Para quem pede "menos movimento", a figura só aparece e some.
 * ---------------------------------------------------------------------------------------------------------------- */

const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** estilo de uma peça: entra vindo de (dx, dy) girando r graus; na saída, volta para lá */
function piece(dx: number, dy: number, r: number, delay: number, leaving: boolean): CSSProperties {
  if (reduceMotion()) return {};
  return {
    ["--dx" as string]: dx + "px",
    ["--dy" as string]: dy + "px",
    ["--r" as string]: r + "deg",
    transformBox: "fill-box",
    transformOrigin: "center",
    animation: leaving
      ? "pieceOut .45s cubic-bezier(.55,0,.85,.35) " + (delay * 0.5).toFixed(3) + "s both"
      : "pieceIn .6s cubic-bezier(.2,.9,.25,1.15) " + delay.toFixed(3) + "s both",
  } as CSSProperties;
}

/** 12 raios do sol: alternam longos (brancos) e curtos (creme) */
const RAYS = Array.from({ length: 12 }, (_, k) => {
  const a = (k * 30 * Math.PI) / 180;
  const long = k % 2 === 0;
  const r0 = 52;
  const r1 = long ? 96 : 80;
  const w = ((long ? 10 : 8) * Math.PI) / 180;
  const pt = (rad: number, ang: number) => (100 + rad * Math.sin(ang)).toFixed(1) + "," + (100 - rad * Math.cos(ang)).toFixed(1);
  return { k, long, points: pt(r0, a - w) + " " + pt(r1, a) + " " + pt(r0, a + w), dx: Math.sin(a), dy: -Math.cos(a) };
});
/** núcleo do sol: octógono */
const OCTAGON = Array.from({ length: 8 }, (_, k) => {
  const a = ((k * 45 + 22.5) * Math.PI) / 180;
  return (100 + 30 * Math.sin(a)).toFixed(1) + "," + (100 - 30 * Math.cos(a)).toFixed(1);
}).join(" ");

function SunArt({ leaving }: { leaving: boolean }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="h-[min(72vmin,560px)] w-[min(72vmin,560px)] overflow-visible">
      {RAYS.map((r) => (
        <polygon key={r.k} points={r.points} fill={r.long ? "#FFFFFF" : "#FFE3B0"} style={piece(r.dx * 260, r.dy * 260, r.k % 2 ? 50 : -50, r.k * 0.025, leaving)} />
      ))}
      <circle cx="100" cy="100" r="44" fill="#FFFFFF" style={piece(0, 0, 0, 0.2, leaving)} />
      <polygon points={OCTAGON} fill="#FFC14D" style={piece(0, 0, 90, 0.3, leaving)} />
    </svg>
  );
}

/** faíscas do raio: [pontos, direção x, direção y] */
const SPARKS: [string, number, number][] = [
  ["34,44 56,38 44,60", -1, -1],
  ["150,26 168,36 148,44", 1, -1],
  ["156,150 178,140 168,166", 1, 1],
  ["26,148 48,156 30,172", -1, 1],
];

function BoltArt({ leaving }: { leaving: boolean }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden className="h-[min(66vmin,520px)] w-[min(66vmin,520px)] overflow-visible">
      {SPARKS.map(([pts, x, y], k) => (
        <polygon key={k} points={pts} fill="#CDEBFF" style={piece(x * 160, y * 160, x * y * 60, 0.22 + k * 0.04, leaving)} />
      ))}
      {/* as duas metades do raio: vêm de cantos opostos e se encaixam (e se abrem na saída) */}
      <polygon points="126,4 50,114 102,114" fill="#FFFFFF" style={piece(-170, -230, -18, 0, leaving)} />
      <polygon points="98,86 150,86 74,196" fill="#E3F2FF" style={piece(170, 230, -18, 0.06, leaving)} />
    </svg>
  );
}

function Curtain({ area, leaving }: { area: SiteArea; leaving: boolean }) {
  const solar = area === "solar";
  const still = reduceMotion();
  return (
    <div role="status" aria-live="polite" className="fixed inset-0 z-[1000] flex items-center justify-center">
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background: solar
            ? "radial-gradient(circle at 50% 50%, #FFD27A 0%, #FFAA2B 40%, #F27A00 100%)"
            : "radial-gradient(circle at 50% 50%, #4DBBFF 0%, #0A84FF 45%, #0050B8 100%)",
          animation: still ? undefined : leaving ? "bgOut .35s ease-in .22s both" : "bgIn .22s ease-out both",
          opacity: still && leaving ? 0 : undefined,
        }}
      />
      <div className="relative">{solar ? <SunArt leaving={leaving} /> : <BoltArt leaving={leaving} />}</div>
      <span className="sr-only">Abrindo {NAME[area]}…</span>
    </div>
  );
}

/**
 * Chave [☀️ Energia solar | 🛵 Mobilidade] (ROADMAP A2): a pílula desliza, a figura de tela cheia cobre a troca até a
 * página nova ficar pronta, as duas homes ficam pré-carregadas e a dica "Novo: troque aqui…" aparece uma vez só.
 */
export function AreaSwitch({ area, className = "" }: { area: SiteArea; className?: string }) {
  const router = useRouter();
  const [cur, setCur] = useState<SiteArea>(area);
  const [target, setTarget] = useState<SiteArea | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();
  const startedAt = useRef(0);
  const [hint, setHint] = useState(false);

  useEffect(() => setCur(area), [area]);
  // pré-carrega as duas homes: o toque já encontra boa parte pronta
  useEffect(() => {
    router.prefetch(HOME.solar);
    router.prefetch(HOME.mobilidade);
  }, [router]);
  // desmonta a figura quando a página nova está pronta (respeitando o tempo mínimo da montagem)
  useEffect(() => {
    if (pending || !target) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - startedAt.current));
    const t1 = setTimeout(() => setLeaving(true), wait);
    const t2 = setTimeout(() => {
      setTarget(null);
      setLeaving(false);
    }, wait + OUT_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pending, target]);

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
        className={"relative grid shrink-0 grid-cols-2 rounded-full bg-black/[.06] p-1 text-[12.5px] font-semibold sm:text-[13px] " + className}
      >
        <span
          aria-hidden
          className={
            "absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full shadow-[0_6px_16px_-8px_rgba(20,22,26,.5)] transition-[transform,background-color] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] " +
            (solar ? "translate-x-0 bg-[#FFB547]" : "translate-x-full bg-[#0A84FF]")
          }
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
              className={
                "relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 transition-colors disabled:cursor-wait " +
                (on ? (a === "solar" ? "text-[#14161A]" : "text-white") : "text-ink/65 hover:text-ink")
              }
            >
              {a === "solar" ? "☀️ Energia solar" : "🛵 Mobilidade"}
            </button>
          );
        })}
        {hint && (
          <span className="absolute left-1/2 top-full z-50 mt-3 w-[250px] -translate-x-1/2">
            <span
              role="note"
              className="relative block rounded-2xl bg-[#14161A] px-4 py-3 text-left text-[13px] font-normal leading-snug text-white shadow-[0_18px_40px_-16px_rgba(20,22,26,.6)] motion-safe:animate-[heroIn_.3s_ease-out]"
            >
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

      {/* desenhada direto na página (fora do topo), para ficar acima de tudo, inclusive do WhatsApp */}
      {target && createPortal(<Curtain area={target} leaving={leaving} />, document.body)}
    </>
  );
}
