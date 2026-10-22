"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowIcon } from "./icons";

/**
 * Fileira que rola para o lado. No celular, arrasta com o dedo; no computador, ganha setas
 * ← → que só aparecem quando há mais conteúdo naquela direção.
 * `arrowTop` posiciona as setas na altura certa (ex.: no meio da foto dos cards).
 */
export function ScrollRow({
  children,
  className = "",
  arrowTop = "top-1/2 -translate-y-1/2",
  label = "Itens",
}: {
  children: ReactNode;
  className?: string;
  arrowTop?: string;
  label?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => {
      setCanPrev(el.scrollLeft > 4);
      setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, []);

  const go = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" });
  };

  const arrow = (show: boolean) =>
    `absolute z-10 hidden h-11 w-11 items-center justify-center rounded-full bg-white text-[18px] text-ink shadow-[0_10px_28px_-10px_rgba(20,22,26,.45)] ring-1 ring-black/5 transition duration-200 hover:bg-ink hover:text-white md:flex ${arrowTop} ${
      show ? "opacity-100" : "pointer-events-none opacity-0"
    }`;

  return (
    <div className="relative" role="region" aria-label={label}>
      <div
        ref={track}
        className={`-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-5 px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
      >
        {children}
      </div>
      <button type="button" aria-label="Anterior" onClick={() => go(-1)} className={`${arrow(canPrev)} left-0 -translate-x-1/2`}>
        <ArrowIcon className="rotate-180" />
      </button>
      <button type="button" aria-label="Próximo" onClick={() => go(1)} className={`${arrow(canNext)} right-0 translate-x-1/2`}>
        <ArrowIcon />
      </button>
    </div>
  );
}
