"use client";
import { useEffect, useRef, useState } from "react";
import { alertDialog } from "@/components/dialog";

function ShareIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" />
      <path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" />
    </svg>
  );
}

/**
 * Compartilhar o produto. No celular abre o menu do próprio aparelho (WhatsApp, Instagram, Direct…);
 * no computador abre um menu com WhatsApp, Facebook e Copiar link.
 * A prévia que aparece no WhatsApp/Instagram é a imagem gerada em opengraph-image.tsx.
 */
export function ShareButton({ url, title, text }: { url: string; title: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function share() {
    // celular (e alguns navegadores de computador): menu nativo
    if (typeof navigator !== "undefined" && navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, text, url });
      } catch {
        /* cancelou */
      }
      return;
    }
    setOpen((o) => !o);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // navegador bloqueou a cópia automática: mostra o link para copiar à mão
      setOpen(false);
      await alertDialog({
        title: "Copie o link",
        message: (
          <input
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1 w-full rounded-xl border border-line bg-bg px-3 py-2 text-[13px] text-ink"
          />
        ),
        confirmText: "Fechar",
      });
    }
  }

  const item = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14px] transition hover:bg-bg";

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={share}
        aria-label="Compartilhar"
        className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[13px] font-medium text-ink-2 transition hover:border-ink"
      >
        <span className="text-[16px]">
          <ShareIcon />
        </span>
        Compartilhar
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-30 w-56 rounded-2xl bg-white p-1.5 shadow-[0_18px_40px_-16px_rgba(20,22,26,.4)] ring-1 ring-black/5">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`}
            target="_blank"
            rel="noopener"
            className={item}
            onClick={() => setOpen(false)}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25D366] text-[13px] text-white">W</span>
            WhatsApp
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noopener"
            className={item}
            onClick={() => setOpen(false)}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1877F2] text-[13px] font-bold text-white">f</span>
            Facebook
          </a>
          <button type="button" onClick={copy} className={item}>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-[13px] text-white">⧉</span>
            {copied ? "Link copiado!" : "Copiar link"}
          </button>
        </div>
      )}
    </div>
  );
}
