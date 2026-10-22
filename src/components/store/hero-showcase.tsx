"use client";
import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from "react";
import Link from "next/link";
import type { Meter } from "@/lib/catalog";
import { SpecMeter } from "./spec-meter";

export type HeroItem = {
  tab: string; // nome da categoria na aba
  slug: string;
  name: string;
  brand: string | null;
  cover: string | null;
  priceText: string;
  installmentText: string | null;
  oldPriceText: string | null;
  off: number;
  meters: Meter[];
};

/** Distância mínima (px) de arrasto para trocar de aba. */
const SWIPE = 60;

/**
 * Vitrine principal: fundo "asfalto", abas por categoria (cada aba mostra o destaque dela),
 * painel de medidores à esquerda e a foto num palco claro à direita.
 * No celular, arrastar para o lado troca de categoria (o conteúdo acompanha o dedo).
 */
export function HeroShowcase({ items }: { items: HeroItem[] }) {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<0 | 1 | -1>(0); // de que lado o novo conteúdo entra
  const tabs = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; lock: "x" | "y" | null } | null>(null);
  const mounted = useRef(false);

  // mantém a aba ativa visível na barra de abas (no celular ela rola)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const tab = tabs.current?.children[i] as HTMLElement | undefined;
    const bar = tabs.current;
    if (tab && bar) bar.scrollTo({ left: tab.offsetLeft - (bar.clientWidth - tab.clientWidth) / 2, behavior: "smooth" });
  }, [i]);

  const it = items[i];
  if (!it) return null;
  const many = items.length > 1;

  const select = (k: number) => {
    if (k === i) return;
    setDir(k > i ? 1 : -1);
    setI(k);
  };
  const step = (s: 1 | -1) => {
    setDir(s);
    setI((k) => (k + s + items.length) % items.length);
  };

  /* ---------- arrastar (toque) ---------- */
  const onTouchStart = (e: TouchEvent) => {
    if (!many) return;
    const t = e.touches[0];
    drag.current = { x: t.clientX, y: t.clientY, dx: 0, lock: null };
  };
  const onTouchMove = (e: TouchEvent) => {
    const d = drag.current;
    if (!d) return;
    const t = e.touches[0];
    const dx = t.clientX - d.x;
    const dy = t.clientY - d.y;
    // decide no começo se o gesto é horizontal (troca de aba) ou vertical (rolar a página)
    if (!d.lock) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      d.lock = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (d.lock !== "x") return;
    d.dx = dx;
    const el = stage.current;
    if (el) {
      el.style.transition = "none";
      el.style.transform = `translateX(${dx * 0.9}px)`;
      el.style.opacity = String(1 - Math.min(Math.abs(dx) / 500, 0.35));
    }
  };
  const onTouchEnd = () => {
    const d = drag.current;
    drag.current = null;
    const el = stage.current;
    if (el) {
      el.style.transition = "transform .3s ease, opacity .3s ease";
      el.style.transform = "";
      el.style.opacity = "";
    }
    if (d?.lock === "x" && Math.abs(d.dx) > SWIPE) step(d.dx < 0 ? 1 : -1);
  };

  const enter = {
    "--hero-x": dir === 0 ? "0px" : `${dir * 48}px`,
    "--hero-y": dir === 0 ? "8px" : "0px",
  } as CSSProperties;

  return (
    <section className="relative overflow-hidden bg-[#14161A] text-white">
      <div className="mx-auto max-w-[1200px] px-5 pb-12 pt-8 sm:pb-16">
        {many && (
          <div
            ref={tabs}
            role="tablist"
            aria-label="Escolha a categoria"
            className="-mx-5 flex gap-1 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {items.map((x, k) => (
              <button
                key={x.tab}
                role="tab"
                aria-selected={k === i}
                onClick={() => select(k)}
                className={`relative whitespace-nowrap px-4 py-3 text-[14px] font-medium transition ${
                  k === i ? "text-white" : "text-white/50 hover:text-white/80"
                }`}
              >
                {x.tab}
                <span className={`absolute inset-x-4 bottom-1 h-[2px] rounded-full transition ${k === i ? "bg-brand" : "bg-transparent"}`} />
              </button>
            ))}
          </div>
        )}

        <div
          ref={stage}
          key={it.slug}
          style={enter}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
          className="mt-6 grid touch-pan-y items-center gap-8 motion-safe:animate-[heroSlide_.4s_ease-out] lg:grid-cols-[1fr_1.15fr] lg:gap-14"
        >
          <div className="order-2 lg:order-1">
            <p className="text-[14px] text-white/55">
              {it.brand ?? it.tab}
              {it.off > 0 && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-[12px] font-semibold text-[#14161A]">−{it.off}%</span>}
            </p>
            <h1 className="font-display mt-2 text-[clamp(34px,5vw,58px)] font-semibold leading-[1.02]">{it.name}</h1>

            {it.meters.length > 0 && (
              <div className="mt-8 max-w-md space-y-5">
                {it.meters.map((m) => <SpecMeter key={m.key} m={m} size="md" tone="dark" />)}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-end gap-x-5 gap-y-2">
              <div>
                {it.oldPriceText && <span className="block text-[13px] text-white/45 line-through">{it.oldPriceText}</span>}
                <span className="font-display text-[30px] font-semibold leading-none">{it.priceText}</span>
              </div>
              {it.installmentText && <span className="pb-1 text-[14px] text-white/60">{it.installmentText}</span>}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={`/produto/${it.slug}`} className="rounded-full bg-brand px-6 py-3 text-[15px] font-semibold text-[#14161A] transition hover:bg-[#FFB547]">
                Comprar
              </Link>
              <Link href={`/produto/${it.slug}#detalhes`} className="rounded-full px-5 py-3 text-[15px] font-medium text-white/85 ring-1 ring-white/20 transition hover:bg-white/5">
                Ficha técnica
              </Link>
            </div>
          </div>

          <div className="order-1 lg:order-2">
            <Link
              href={`/produto/${it.slug}`}
              draggable={false}
              className="flex aspect-[4/3] items-center justify-center rounded-[32px] bg-[radial-gradient(120%_90%_at_50%_100%,#FFFFFF_0%,#E9ECF0_70%)]"
            >
              {it.cover && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.cover} alt={it.name} draggable={false} className="blend-photo max-h-[86%] max-w-[88%] object-contain" />
              )}
            </Link>

            {/* bolinhas (só no celular): mostram que dá para arrastar e em qual categoria está */}
            {many && (
              <div className="mt-4 flex justify-center gap-1.5 lg:hidden" aria-hidden>
                {items.map((x, k) => (
                  <span
                    key={x.tab}
                    className={`h-1.5 rounded-full transition-all duration-300 ${k === i ? "w-5 bg-brand" : "w-1.5 bg-white/25"}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
