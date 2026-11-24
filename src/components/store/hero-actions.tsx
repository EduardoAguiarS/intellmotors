"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { waLink } from "@/lib/store";
import { useSiteContact } from "./site-contact";

export type HeroSpec = { label: string; value: string };

type Item = {
  slug: string;
  name: string;
  brand: string | null;
  cover: string | null;
  priceText: string;
  installmentText: string | null;
  /** botão principal (kits: "Pedir orçamento", direto no formulário) */
  ctaLabel?: string;
  ctaHref?: string;
  specs: HeroSpec[];
  summary: string | null;
  video: string | null;
};

type Owner = { name: string; photo: string | null };

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden>
      <path d="M12 2.8a9.2 9.2 0 0 0-7.9 13.9L3 21l4.4-1.1A9.2 9.2 0 1 0 12 2.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path
        d="M9.3 7.6c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.2 5 4.4 2.5 1 3 .8 3.5.7.5 0 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.5-.3l-1.9-.9c-.3-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.6-1.5-1.8-.2-.3 0-.4.1-.5l.4-.5.3-.5c.1-.2 0-.3 0-.4l-.8-2z"
        fill="currentColor"
      />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden>
      <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
    </svg>
  );
}

/** Abre por cima da página inteira (fora da vitrine, que se move ao arrastar). */
function Overlay({ onClose, children, className }: { onClose: () => void; children: ReactNode; className: string }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  // no React, eventos dentro do portal "sobem" até a vitrine: sem isso, rolar a ficha arrastaria a vitrine
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return createPortal(
    <div
      className={className}
      onClick={onClose}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onTouchCancel={stop}
      role="dialog"
      aria-modal="true"
    >
      {children}
    </div>,
    document.body
  );
}

/**
 * Botões da vitrine do topo. Cada um faz uma coisa:
 * - Comprar: vai para a página do produto (escolher cor, calcular entrega).
 * - ▶ Ver em ação (se o produto tiver vídeo): vídeo em tela cheia, ali mesmo.
 * - Ficha técnica: gaveta com as especificações, sem sair da home.
 * - WhatsApp: conversa com o dono já perguntando sobre aquele produto.
 */
export function HeroActions({ item, owner }: { item: Item; owner: Owner }) {
  const [sheet, setSheet] = useState(false);
  const [video, setVideo] = useState(false);
  const contact = useSiteContact(); // WhatsApp da loja que o site está mostrando (multiloja)
  const ask = waLink(`Oi! Vi o ${item.name} no site e queria saber mais.`, contact?.whatsapp);

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          href={item.ctaHref ?? `/produto/${item.slug}`}
          className="rounded-full bg-brand px-6 py-3 text-[15px] font-semibold text-on-brand transition hover:brightness-110"
        >
          {item.ctaLabel ?? "Comprar"}
        </Link>
        {item.video ? (
          <button
            type="button"
            onClick={() => setVideo(true)}
            className="inline-flex items-center gap-2 rounded-full bg-white/10 px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] text-[#14161A]">
              <PlayIcon />
            </span>
            Ver em ação
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSheet(true)}
            className="rounded-full px-5 py-3 text-[15px] font-medium text-white/85 ring-1 ring-white/20 transition hover:bg-white/5"
          >
            Ficha técnica
          </button>
        )}
        <a
          href={ask}
          target="_blank"
          rel="noopener"
          aria-label={`Perguntar ao ${owner.name} sobre este produto pelo WhatsApp`}
          title={`Perguntar ao ${owner.name}`}
          className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-5 py-3 text-[15px] font-semibold text-white transition hover:bg-[#1DA851]"
        >
          <span className="text-[18px]">
            <WhatsAppIcon />
          </span>
          WhatsApp
        </a>
      </div>
      {item.video && item.specs.length > 0 && (
        <button type="button" onClick={() => setSheet(true)} className="mt-3 text-[13px] font-medium text-white/60 underline-offset-4 hover:text-white hover:underline">
          Ver ficha técnica completa
        </button>
      )}

      {sheet && <SpecSheet item={item} ask={ask} ownerName={owner.name} onClose={() => setSheet(false)} />}
      {video && item.video && <VideoPlayer item={item} src={item.video} onClose={() => setVideo(false)} />}
    </>
  );
}

/** Gaveta da ficha técnica: sobe de baixo no celular, janela no centro no computador. */
function SpecSheet({ item, ask, ownerName, onClose }: { item: Item; ask: string; ownerName: string; onClose: () => void }) {
  return (
    <Overlay
      onClose={onClose}
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 backdrop-blur-sm motion-safe:animate-[loaderIn_.2s_ease-out] sm:items-center sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-[520px] overflow-y-auto rounded-t-[28px] bg-white p-6 text-ink shadow-2xl motion-safe:animate-[sheetUp_.32s_cubic-bezier(.2,.8,.2,1)] sm:rounded-[28px]"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line sm:hidden" />
        <div className="flex items-start gap-4">
          {item.cover && (
            <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#EEF0F3]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.cover} alt="" className="blend-photo max-h-[85%] max-w-[85%] object-contain" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            {item.brand && <span className="text-[13px] text-muted">{item.brand}</span>}
            <h3 className="font-display text-[20px] font-semibold leading-tight">{item.name}</h3>
            <b className="mt-1 block text-[17px]">{item.priceText}</b>
            {item.installmentText && <span className="text-[13px] text-muted">{item.installmentText}</span>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bg text-[20px] text-muted hover:text-ink">
            ×
          </button>
        </div>

        <h4 className="mt-6 text-[13px] font-semibold uppercase tracking-wider text-muted">Ficha técnica</h4>
        {item.specs.length ? (
          <dl className="mt-2 divide-y divide-line-2 rounded-2xl bg-bg px-4">
            {item.specs.map((s) => (
              <div key={s.label} className="flex items-baseline justify-between gap-4 py-3 text-[14.5px]">
                <dt className="text-muted">{s.label}</dt>
                <dd className="text-right font-semibold [overflow-wrap:anywhere]">{s.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-muted">Especificações na página do produto.</p>
        )}
        {item.summary && <p className="mt-4 line-clamp-4 whitespace-pre-line text-[14px] leading-relaxed text-ink-2">{item.summary}</p>}

        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <Link href={item.ctaHref ?? `/produto/${item.slug}`} className="rounded-full bg-brand py-3.5 text-center text-[15px] font-semibold text-on-brand transition hover:brightness-110">
            {item.ctaLabel ?? "Comprar"}
          </Link>
          <a
            href={ask}
            target="_blank"
            rel="noopener"
            className="rounded-full bg-[#25D366] py-3.5 text-center text-[15px] font-semibold text-white transition hover:bg-[#1DA851]"
          >
            Perguntar ao {ownerName}
          </a>
        </div>
      </div>
    </Overlay>
  );
}

/** Vídeo do produto em tela cheia (formato reels). Começa com som: o clique no botão permite. */
function VideoPlayer({ item, src, onClose }: { item: Item; src: string; onClose: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = false;
    void v.play().catch(() => {
      v.muted = true;
      void v.play().catch(() => {});
    });
  }, []);

  return (
    <Overlay
      onClose={onClose}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-3 motion-safe:animate-[loaderIn_.2s_ease-out]"
    >
      <div onClick={(e) => e.stopPropagation()} className="relative aspect-[9/16] h-[min(88vh,820px)] max-w-full overflow-hidden rounded-[26px] bg-[#14161A]">
        <video ref={ref} src={src} controls playsInline loop className="h-full w-full object-contain" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-[24px] leading-none text-white backdrop-blur"
        >
          ×
        </button>
        <Link
          href={item.ctaHref ?? `/produto/${item.slug}`}
          className="absolute inset-x-4 bottom-16 rounded-full bg-brand py-3 text-center text-[15px] font-semibold text-on-brand shadow-lg transition hover:brightness-110"
        >
          {item.ctaLabel ?? "Comprar"} · {item.priceText}
        </Link>
      </div>
    </Overlay>
  );
}
