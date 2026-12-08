"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { STORE, waLink } from "@/lib/store";
import { useSiteContact } from "./site-contact";
import { loginHref } from "@/lib/login-next";

/*
 * Menu da loja no celular (até 1024 px), no estilo Apple: o ☰ abre uma tela cheia com as
 * categorias em letras grandes e, embaixo, atalhos menores (conta, sacola, suporte, WhatsApp).
 * Quem é da equipe vê o botão "Painel da loja".
 */

type Cat = { slug: string; name: string };

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      {open ? (
        <path d="M6 6l12 12M18 6L6 18" />
      ) : (
        <>
          <path d="M4 8h16" />
          <path d="M4 16h16" />
        </>
      )}
    </svg>
  );
}

export function StoreMenu({ categories, isStaff, loggedIn }: { categories: Cat[]; isStaff: boolean; loggedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const contact = useSiteContact(); // WhatsApp da loja que o site está mostrando (multiloja)

  // fecha ao navegar (e ao tocar em qualquer link do menu, inclusive para a mesma página com outro filtro)
  useEffect(() => setOpen(false), [pathname]);
  // trava a rolagem da página por baixo e fecha com Esc
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // a cor vai em cada link (duas classes de cor juntas brigam e a última do CSS ganha)
  const big = "block py-1.5 text-[30px] font-semibold leading-tight tracking-tight transition active:opacity-60";
  const small = "block py-2 text-[16px] font-medium text-ink-2 active:opacity-60";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Fechar menu" : "Abrir menu"}
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full text-[22px] text-ink/80 hover:bg-black/[.05] lg:hidden"
      >
        <MenuIcon open={false} />
      </button>

      {/* portal no <body>: dentro do topo (que tem camada própria) o balão do Binho ficaria por cima do menu */}
      {open &&
        createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
          className="fixed inset-0 z-[80] overflow-y-auto bg-[#fafafc] pb-[calc(32px+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] motion-safe:animate-[loaderIn_.18s_ease-out] lg:hidden"
        >
          <div className="flex h-12 items-center justify-end px-4 sm:h-14 sm:px-5">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar menu"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[24px] text-ink/80 hover:bg-black/[.05]"
            >
              <MenuIcon open />
            </button>
          </div>

          <nav aria-label="Categorias" className="px-10 pt-2">
            {categories.map((c, i) => (
              <Link
                key={c.slug}
                href={`/catalogo?categoria=${c.slug}`}
                className={`${big} text-ink motion-safe:animate-[heroIn_.35s_ease-out_both]`}
                style={{ animationDelay: `${40 + i * 30}ms` }}
              >
                {c.name}
              </Link>
            ))}
            <Link
              href="/catalogo?ofertas=1"
              className={`${big} text-brand-700 motion-safe:animate-[heroIn_.35s_ease-out_both]`}
              style={{ animationDelay: `${40 + categories.length * 30}ms` }}
            >
              Ofertas
            </Link>
            <Link
              href="/catalogo"
              className={`${big} text-ink motion-safe:animate-[heroIn_.35s_ease-out_both]`}
              style={{ animationDelay: `${70 + categories.length * 30}ms` }}
            >
              Todos os produtos
            </Link>
          </nav>

          <div className="mt-8 border-t border-line px-10 pt-5">
            <Link href={loggedIn ? "/conta" : loginHref(`${pathname ?? "/"}${typeof window !== "undefined" ? window.location.search : ""}`)} className={small}>
              {loggedIn ? "Minha conta e pedidos" : "Entrar ou criar conta"}
            </Link>
            <Link href="/carrinho" className={small}>Sacola</Link>
            <Link href="/suporte" className={small}>Suporte e assistência técnica</Link>
            <a href={waLink(`Olá! Vim pelo site da ${STORE.name}.`, contact?.whatsapp)} target="_blank" rel="noopener" className={`${small} text-[#128C7E]`}>
              Falar no WhatsApp{contact?.multi ? ` · ${contact.city}` : ""}
            </a>
          </div>

          {isStaff && (
            <div className="mt-6 px-10">
              {/* equipe: atalho para o painel */}
              <a
                href="/admin"
                className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#14161A] px-5 text-[15px] font-semibold text-white active:opacity-80"
              >
                <span aria-hidden>📊</span> Painel da loja
              </a>
            </div>
          )}
        </div>,
          document.body
        )}
    </>
  );
}
