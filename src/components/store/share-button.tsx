"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { alertDialog } from "@/components/dialog";
import { waShare } from "@/lib/store";

/* ---------- ícones ---------- */

function ShareIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5" />
      <path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" />
    </svg>
  );
}

function WhatsAppGlyph() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2.8a9.2 9.2 0 0 0-7.9 13.9L3 21l4.4-1.1A9.2 9.2 0 1 0 12 2.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path
        d="M9.3 7.6c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.2 5 4.4 2.5 1 3 .8 3.5.7.5 0 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.5-.3l-1.9-.9c-.3-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.6-1.5-1.8-.2-.3 0-.4.1-.5l.4-.5.3-.5c.1-.2 0-.3 0-.4l-.8-2z"
        fill="currentColor"
      />
    </svg>
  );
}

function FacebookGlyph() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" aria-hidden>
      <path d="M13.6 21v-7.6h2.6l.4-3.1h-3V8.4c0-.9.3-1.5 1.5-1.5h1.6V4.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.3H7.9v3.1h2.6V21h3.1z" fill="currentColor" />
    </svg>
  );
}

function InstagramGlyph() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="3.9" />
      <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LinkGlyph() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
    </svg>
  );
}

/* ---------- botão ---------- */

/**
 * Compartilhar o produto.
 * - Celular: abre o menu do próprio aparelho (WhatsApp, Instagram Direct/Stories, Telegram…).
 * - Computador: painel com WhatsApp, Facebook, Instagram e Copiar link. O Instagram não aceita
 *   compartilhamento direto pelo navegador do computador; ali o link é copiado e o Direct abre em nova guia.
 * A prévia que aparece ao colar o link é a imagem gerada em opengraph-image.tsx.
 */
export function ShareButton({ url, title, text }: { url: string; title: string; text: string }) {
  const [open, setOpen] = useState(false);
  // de onde veio a última cópia: o bloco "Copiar" só fica verde quando ele mesmo (ou a faixa do link) copiou
  const [copied, setCopied] = useState<"link" | "instagram" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function share() {
    // celular: menu nativo (é onde o Instagram aparece)
    if (typeof navigator !== "undefined" && navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, text, url });
      } catch {
        /* cancelou */
      }
      return;
    }
    setNote(null);
    setOpen((o) => !o);
  }

  async function copy(from: "link" | "instagram" = "link") {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(from);
      setNote(from === "instagram" ? "Link copiado! Cole na conversa do Instagram." : null);
      setTimeout(() => setCopied(null), 2000);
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

  const shortUrl = url.replace(/^https?:\/\//, "");

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={share}
        aria-label="Compartilhar"
        aria-expanded={open}
        // no celular: só o ícone, redondo (cabe na linha da marca); no computador: ícone + texto
        className="flex h-9 w-9 items-center justify-center gap-1.5 rounded-full border border-line bg-white text-[13px] font-medium text-ink-2 transition hover:border-ink sm:w-auto sm:px-3"
      >
        <span className="text-[16px]">
          <ShareIcon />
        </span>
        <span className="hidden sm:inline">Compartilhar</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Compartilhar produto"
          className="absolute right-0 top-11 z-30 w-[300px] rounded-[22px] bg-white p-4 shadow-[0_24px_60px_-20px_rgba(20,22,26,.45)] ring-1 ring-black/5 motion-safe:animate-[heroIn_.18s_ease-out]"
        >
          <div className="flex items-center justify-between">
            <b className="font-display text-[16px] font-semibold">Compartilhar</b>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[18px] text-muted transition hover:bg-bg hover:text-ink"
            >
              ×
            </button>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-1">
            <Target
              href={waShare(`${text} ${url}`)}
              label="WhatsApp"
              className="bg-[#25D366]"
              onClick={() => setOpen(false)}
            >
              <WhatsAppGlyph />
            </Target>
            <Target
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
              label="Facebook"
              className="bg-[#1877F2]"
              onClick={() => setOpen(false)}
            >
              <FacebookGlyph />
            </Target>
            <Target
              href="https://www.instagram.com/direct/inbox/"
              label="Instagram"
              className="bg-[radial-gradient(circle_at_30%_110%,#FFDC80_0%,#FCAF45_15%,#F77737_30%,#E1306C_55%,#C13584_75%,#833AB4_100%)]"
              // copia já no clique (antes de abrir a nova guia) e avisa para colar no Direct
              onClick={() => void copy("instagram")}
            >
              <InstagramGlyph />
            </Target>
            <Target label={copied === "link" ? "Copiado!" : "Copiar"} className={copied === "link" ? "bg-green" : "bg-ink"} onClick={() => void copy()}>
              {copied === "link" ? "✓" : <LinkGlyph />}
            </Target>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-bg py-1.5 pl-3.5 pr-1.5">
            <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted">{shortUrl}</span>
            <button
              type="button"
              onClick={() => void copy()}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold text-white transition ${copied === "link" ? "bg-green" : "bg-ink hover:bg-brand hover:text-[#14161A]"}`}
            >
              {copied === "link" ? "Copiado ✓" : "Copiar"}
            </button>
          </div>

          {note && <p className="mt-2.5 text-center text-[12.5px] font-medium text-green">{note}</p>}
        </div>
      )}
    </div>
  );
}

/** Um destino do painel: círculo colorido com o ícone e o nome embaixo. */
function Target({
  href, label, className, onClick, children,
}: {
  href?: string;
  label: string;
  className: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const inner = (
    <>
      <span className={`flex h-12 w-12 items-center justify-center rounded-full text-[22px] text-white shadow-[0_8px_18px_-10px_rgba(0,0,0,.5)] transition group-hover:scale-105 ${className}`}>
        {children}
      </span>
      <span className="text-[11.5px] font-medium text-ink-2">{label}</span>
    </>
  );
  // sem o contorno preto do navegador ao voltar da nova guia; anel laranja só na navegação por teclado
  const cls =
    "group flex flex-col items-center gap-1.5 rounded-xl py-1.5 outline-none transition hover:bg-bg focus-visible:ring-2 focus-visible:ring-brand";
  return href ? (
    <a href={href} target="_blank" rel="noopener" onClick={onClick} className={cls}>
      {inner}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}
