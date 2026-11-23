"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { SiteArea } from "@/lib/products";

const COOKIE = "area";
const readCookie = () => (document.cookie.match(/(?:^|; )area=([^;]*)/)?.[1] === "solar" ? "solar" : "mobilidade");
const writeCookie = (a: SiteArea) => {
  document.cookie = `${COOKIE}=${a}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
};

/** Garante a área certa ao abrir uma página de uma área por link direto (ex.: um kit solar). */
export function useAreaCookie(area: SiteArea) {
  const router = useRouter();
  useEffect(() => {
    if (readCookie() !== area) {
      writeCookie(area);
      router.refresh();
    }
  }, [area, router]);
}

/**
 * Chave [☀️ Energia solar | 🛵 Mobilidade] (ROADMAP A2): a "pílula" desliza para o lado escolhido, a escolha fica
 * guardada e leva para a home da área.
 */
export function AreaSwitch({ area, className = "" }: { area: SiteArea; className?: string }) {
  const router = useRouter();
  const [cur, setCur] = useState<SiteArea>(area);
  useEffect(() => setCur(area), [area]);

  const go = (a: SiteArea) => {
    if (a === cur) return;
    setCur(a);
    writeCookie(a);
    router.push(a === "solar" ? "/energia-solar" : "/");
    router.refresh();
  };

  const solar = cur === "solar";
  return (
    <div role="tablist" aria-label="Área do site" className={`relative grid shrink-0 grid-cols-2 rounded-full bg-black/[.06] p-1 text-[12.5px] font-semibold sm:text-[13px] ${className}`}>
      <span
        aria-hidden
        className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full shadow-[0_6px_16px_-8px_rgba(20,22,26,.5)] transition-[transform,background-color] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${
          solar ? "translate-x-0 bg-[#FFB547]" : "translate-x-full bg-[#0A84FF]"
        }`}
      />
      <button
        type="button"
        role="tab"
        aria-selected={solar}
        onClick={() => go("solar")}
        className={`relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 transition-colors ${solar ? "text-[#14161A]" : "text-ink/65 hover:text-ink"}`}
      >
        ☀️ Energia solar
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={!solar}
        onClick={() => go("mobilidade")}
        className={`relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 transition-colors ${!solar ? "text-white" : "text-ink/65 hover:text-ink"}`}
      >
        🛵 Mobilidade
      </button>
    </div>
  );
}

/** Garante a área desta página (ex.: /energia-solar → solar; home de mobilidade → mobilidade). */
export function AreaSync({ area }: { area: SiteArea }) {
  useAreaCookie(area);
  return null;
}
