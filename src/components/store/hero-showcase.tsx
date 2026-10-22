"use client";
import { useState } from "react";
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

/**
 * Vitrine principal: fundo "asfalto", abas por categoria (cada aba mostra o destaque dela),
 * painel de medidores à esquerda e a foto num palco claro à direita.
 */
export function HeroShowcase({ items }: { items: HeroItem[] }) {
  const [i, setI] = useState(0);
  const it = items[i];
  if (!it) return null;

  return (
    <section className="relative overflow-hidden bg-[#14161A] text-white">
      {/* linhas de faixa de rua, discretas, só na lateral */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-[52%] hidden w-[3px] bg-[repeating-linear-gradient(to_bottom,rgba(255,255,255,.07)_0_38px,transparent_38px_70px)] lg:block"
      />
      <div className="mx-auto max-w-[1200px] px-5 pb-12 pt-8 sm:pb-16">
        {items.length > 1 && (
          <div role="tablist" aria-label="Escolha a categoria" className="-mx-5 flex gap-1 overflow-x-auto px-5 [scrollbar-width:none]">
            {items.map((x, k) => (
              <button
                key={x.tab}
                role="tab"
                aria-selected={k === i}
                onClick={() => setI(k)}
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

        <div key={it.slug} className="mt-6 grid items-center gap-8 motion-safe:animate-[heroIn_.45s_ease-out] lg:grid-cols-[1fr_1.15fr] lg:gap-14">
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

          <Link
            href={`/produto/${it.slug}`}
            className="order-1 flex aspect-[4/3] items-center justify-center rounded-[32px] bg-[radial-gradient(120%_90%_at_50%_100%,#FFFFFF_0%,#E9ECF0_70%)] lg:order-2"
          >
            {it.cover && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={it.cover} alt={it.name} className="blend-photo max-h-[86%] max-w-[88%] object-contain" />
            )}
          </Link>
        </div>
      </div>
    </section>
  );
}
