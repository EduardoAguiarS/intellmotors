"use client";
import { useState, type ReactNode } from "react";

/** No celular, os filtros ficam atrás de um botão; no computador (lg), sempre abertos na lateral. */
export function CollapsibleFilters({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between rounded-2xl bg-white px-5 py-3.5 text-[15px] font-semibold lg:hidden"
      >
        <span>
          Filtros
          {active > 0 && <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-[12px] text-[#14161A]">{active}</span>}
        </span>
        <span className={`text-muted transition ${open ? "rotate-180" : ""}`} aria-hidden>⌄</span>
      </button>
      <div className={`${open ? "mt-2 block" : "hidden"} lg:mt-0 lg:block`}>{children}</div>
    </div>
  );
}
