"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { setAdminStore } from "@/lib/admin-store-actions";

type Opt = { id: string; name: string; city: string; state: string; active: boolean };

/**
 * Seletor de loja do painel (multiloja). Menu próprio (a lista nativa do navegador fica branca e destoa
 * do painel escuro). Cada opção é um botão do formulário: escolher já troca a loja.
 * Só aparece quando a pessoa tem mais de uma loja para ver.
 */
export function StoreSwitcher({
  stores,
  currentId,
  canAll,
  next,
  compact = false,
}: {
  stores: Opt[];
  currentId: string | null;
  canAll: boolean;
  next: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = stores.find((s) => s.id === currentId) ?? null;
  const label = current?.name ?? "Todas as lojas";

  // trocar de loja recarrega A MESMA tela, com os mesmos filtros e busca (só tira o aviso de "salvo"/erro)
  const pathname = usePathname();
  const params = useSearchParams();
  const keep = new URLSearchParams(params.toString());
  keep.delete("ok");
  keep.delete("erro");
  const here = pathname ? `${pathname}${keep.size ? `?${keep}` : ""}` : next;

  // fecha ao tocar fora ou apertar Esc
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const option = (value: string, title: string, sub: string, selected: boolean, muted = false) => (
    <button
      key={value}
      type="submit"
      name="store"
      value={value}
      role="menuitemradio"
      aria-checked={selected}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
        selected ? "bg-blue/15" : "hover:bg-white/[0.06]"
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[13.5px] font-semibold ${selected ? "text-white" : muted ? "text-[#8b909c]" : "text-[#e6e8ec]"}`}>
          {title}
        </span>
        <span className="block truncate text-[11.5px] text-[#8b909c]">{sub}</span>
      </span>
      {selected && <span aria-hidden className="text-[14px] font-bold text-blue">✓</span>}
    </button>
  );

  return (
    <div ref={box} className={`relative ${compact ? "min-w-0" : "px-1 pb-4"}`}>
      {!compact && (
        <span className="mb-1.5 block px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6b7080]">Loja</span>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex w-full items-center gap-2 rounded-xl border bg-white/[0.04] text-left font-semibold text-white transition-colors hover:bg-white/[0.08] disabled:opacity-60 ${
          open ? "border-blue/60" : "border-white/10"
        } ${compact ? "max-w-[190px] py-1.5 pl-2.5 pr-2 text-[13px]" : "py-2.5 pl-3 pr-2.5 text-[13.5px]"}`}
      >
        <span aria-hidden className="text-[14px]">🏬</span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        <span aria-hidden className={`text-[10px] text-[#aeb4c0] transition-transform ${open ? "rotate-180" : ""}`}>
          {busy ? "…" : "▼"}
        </span>
      </button>

      {open && (
        <form
          action={setAdminStore}
          onSubmit={() => {
            setBusy(true);
            setOpen(false);
          }}
          role="menu"
          className={`absolute z-50 mt-1.5 max-h-[60vh] overflow-auto rounded-2xl border border-white/10 bg-[#1d2027] p-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.45)] ${
            compact ? "right-0 w-[260px]" : "left-1 right-1"
          }`}
        >
          <input type="hidden" name="next" value={here} />
          {canAll && (
            <>
              {option("todas", "Todas as lojas", "Visão da rede inteira", currentId === null)}
              <div className="mx-3 my-1 h-px bg-white/10" />
            </>
          )}
          {stores.map((s) =>
            option(s.id, s.name, `${s.city}/${s.state}${s.active ? "" : " · inativa"}`, s.id === currentId, !s.active)
          )}
        </form>
      )}
    </div>
  );
}
