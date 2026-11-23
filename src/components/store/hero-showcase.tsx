"use client";
import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from "react";
import Link from "next/link";
import type { Meter } from "@/lib/catalog";
import { SpecMeter } from "./spec-meter";
import { HeroActions, type HeroSpec } from "./hero-actions";

export type HeroItem = {
  tab: string; // nome da categoria na aba
  slug: string;
  name: string;
  brand: string | null;
  cover: string | null;
  priceText: string;
  installmentText: string | null;
  ctaLabel?: string;
  ctaHref?: string;
  oldPriceText: string | null;
  off: number;
  meters: Meter[];
  /** ficha técnica completa (gaveta) */
  specs: HeroSpec[];
  /** começo da descrição (gaveta) */
  summary: string | null;
  /** vídeo do produto: troca "Ficha técnica" por "▶ Ver em ação" */
  video: string | null;
};

/** Distância mínima (px) de arrasto para trocar de aba. */
const SWIPE = 60;

/**
 * Vitrine principal: fundo "asfalto", abas por categoria, painel de medidores à esquerda e a foto
 * num palco claro à direita.
 * Cada categoria pode ter VÁRIOS destaques (em sequência, na ordem de Home e destaques):
 * arrastar (celular), as setas ‹ › ou as bolinhas passam produto a produto, e a aba acompanha;
 * tocar numa aba vai para o primeiro destaque daquela categoria.
 */
export function HeroShowcase({ items, owner }: { items: HeroItem[]; owner: { name: string; photo: string | null } }) {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<0 | 1 | -1>(0); // de que lado o novo conteúdo entra
  const tabs = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; lock: "x" | "y" | null } | null>(null);
  const mounted = useRef(false);

  // abas = categorias (sem repetir), na ordem em que aparecem
  const tabNames = items.map((x) => x.tab).filter((t, k, all) => all.indexOf(t) === k);
  const activeTab = Math.max(0, tabNames.indexOf(items[i]?.tab ?? ""));

  // mantém a aba ativa visível na barra de abas (no celular ela rola)
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const tab = tabs.current?.children[activeTab] as HTMLElement | undefined;
    const bar = tabs.current;
    if (tab && bar) bar.scrollTo({ left: tab.offsetLeft - (bar.clientWidth - tab.clientWidth) / 2, behavior: "smooth" });
  }, [activeTab]);

  const it = items[i];
  if (!it) return null;
  const many = items.length > 1;
  const sameTab = items.filter((x) => x.tab === it.tab);
  const posInTab = sameTab.findIndex((x) => x.slug === it.slug);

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
        {tabNames.length > 1 && (
          <div
            ref={tabs}
            role="tablist"
            aria-label="Escolha a categoria"
            className="-mx-5 flex gap-1 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {tabNames.map((name, t) => {
              const count = items.filter((x) => x.tab === name).length;
              return (
                <button
                  key={name}
                  role="tab"
                  aria-selected={t === activeTab}
                  onClick={() => select(items.findIndex((x) => x.tab === name))}
                  className={`relative whitespace-nowrap px-4 py-3 text-[14px] font-medium transition ${
                    t === activeTab ? "text-white" : "text-white/50 hover:text-white/80"
                  }`}
                >
                  {name}
                  {count > 1 && <span className="ml-1.5 text-[11px] text-white/40">{count}</span>}
                  <span className={`absolute inset-x-4 bottom-1 h-[2px] rounded-full transition ${t === activeTab ? "bg-brand" : "bg-transparent"}`} />
                </button>
              );
            })}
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
              {sameTab.length > 1 && (
                <span className="mr-2 rounded-full bg-white/10 px-2 py-0.5 text-[12px] font-semibold text-white/75">
                  {posInTab + 1} de {sameTab.length}
                </span>
              )}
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
            {/* Comprar · ▶ Ver em ação ou Ficha técnica (abrem ali mesmo) · perguntar ao dono no WhatsApp */}
            <HeroActions item={it} owner={owner} />
          </div>

          <div className="order-1 lg:order-2">
            <Link
              href={`/produto/${it.slug}`}
              draggable={false}
              className="relative block aspect-[4/3] overflow-hidden rounded-[32px] bg-[radial-gradient(120%_90%_at_50%_100%,#FFFFFF_0%,#E9ECF0_70%)]"
            >
              {it.cover && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={it.cover} alt={it.name} draggable={false} className="blend-photo absolute inset-0 m-auto max-h-[86%] max-w-[88%] object-contain" />
              )}
            </Link>

            {/* bolinhas (uma por produto, agrupadas por categoria) + setas no computador */}
            {many && (
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Produto anterior"
                  className="hidden h-9 w-9 items-center justify-center rounded-full text-[20px] text-white/70 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white lg:flex"
                >
                  ‹
                </button>
                <div className="flex items-center gap-1.5">
                  {items.map((x, k) => (
                    <button
                      key={x.slug}
                      type="button"
                      onClick={() => select(k)}
                      aria-label={`${x.tab}: ${x.name}`}
                      className={`h-1.5 rounded-full transition-all duration-300 ${k === i ? "w-5 bg-brand" : "w-1.5 bg-white/25 hover:bg-white/50"} ${
                        k > 0 && items[k - 1].tab !== x.tab ? "ml-2" : ""
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Próximo produto"
                  className="hidden h-9 w-9 items-center justify-center rounded-full text-[20px] text-white/70 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white lg:flex"
                >
                  ›
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
