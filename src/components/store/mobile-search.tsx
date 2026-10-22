"use client";
import { useState } from "react";
import { SearchIcon } from "./icons";

/** Busca no celular: a lupa abre uma barra logo abaixo do cabeçalho, com o teclado já aberto. */
export function MobileSearch() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Fechar busca" : "Buscar"}
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full text-[18px] text-ink/80 hover:bg-black/[.05] md:hidden"
      >
        {open ? <span className="text-[22px] leading-none">×</span> : <SearchIcon />}
      </button>
      {open && (
        <form action="/catalogo" className="absolute inset-x-0 top-full z-50 border-b border-black/[.07] bg-white px-5 py-3 md:hidden">
          <div className="flex h-11 items-center gap-2 rounded-full bg-black/[.05] pl-4 pr-1.5 focus-within:ring-2 focus-within:ring-brand/40">
            <SearchIcon className="shrink-0 text-[17px] text-muted" />
            <input
              name="q"
              autoFocus
              enterKeyHint="search"
              placeholder="Buscar patinete, moto, triciclo…"
              aria-label="Buscar produtos"
              className="w-full bg-transparent text-[15px] outline-none placeholder:text-muted"
            />
            <button className="shrink-0 rounded-full bg-ink px-4 py-1.5 text-[13px] font-semibold text-white">Buscar</button>
          </div>
        </form>
      )}
    </>
  );
}
