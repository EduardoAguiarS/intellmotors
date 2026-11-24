"use client";
import { createContext, useContext, useEffect, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ADMIN_AREAS, ADMIN_AREA_COOKIE, activeHref, areaOfPath, type AdminArea } from "@/lib/admin-area";

/*
 * Painel por área (ROADMAP A4): chave [☀️ Solar | 🛵 Mobilidade | ⚙️ Geral] e menu só da área escolhida.
 * A área fica guardada no aparelho (cookie) e acompanha a página aberta (um aviso que abre um pedido leva o menu para
 * Mobilidade). Ao trocar pela chave, a pessoa vai para a tela inicial da área.
 */

export type AdminNavItem = { key: string; href: string; label: string; short: string; icon: string; area: AdminArea | null; badge: number };

type Ctx = { area: AdminArea; areas: AdminArea[]; items: AdminNavItem[]; pending: boolean; go: (a: AdminArea) => void };
const AreaCtx = createContext<Ctx | null>(null);

const writeCookie = (a: AdminArea) => {
  document.cookie = `${ADMIN_AREA_COOKIE}=${a}; path=/admin; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
};

export function AdminAreaProvider({
  initial,
  fallback,
  areas,
  items,
  children,
}: {
  initial: string | null;
  fallback: AdminArea;
  areas: AdminArea[];
  items: AdminNavItem[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, start] = useTransition();
  const valid = (a: string | null | undefined): a is AdminArea => !!a && (areas as string[]).includes(a);
  const [area, setArea] = useState<AdminArea>(() => {
    const p = areaOfPath(pathname);
    return valid(p) ? p : valid(initial) ? initial : fallback;
  });

  // a área acompanha a página aberta (só quando a página muda: a troca pela chave não é desfeita)
  useEffect(() => {
    const p = areaOfPath(pathname);
    if (valid(p)) {
      setArea(p);
      writeCookie(p);
    } else writeCookie(area);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const go = (a: AdminArea) => {
    if (pending) return;
    setArea(a);
    writeCookie(a);
    start(() => {
      router.push("/admin");
      router.refresh();
    });
  };

  return <AreaCtx.Provider value={{ area, areas, items, pending, go }}>{children}</AreaCtx.Provider>;
}

export function useAdminArea() {
  const c = useContext(AreaCtx);
  if (!c) throw new Error("useAdminArea fora do AdminAreaProvider");
  return c;
}

/** Chave da área. "side": lateral do computador (ícone em cima do nome); "top": topo do celular (em linha). */
export function AdminAreaSwitch({ variant = "side", className = "" }: { variant?: "side" | "top"; className?: string }) {
  const { area, areas, items, pending, go } = useAdminArea();
  if (areas.length < 2) return null;
  const side = variant === "side";
  const list = ADMIN_AREAS.filter((a) => areas.includes(a.id));
  return (
    <>
      <div
        role="tablist"
        aria-label="Área do painel"
        aria-busy={pending}
        className={`grid gap-1 p-1 ${side ? "mx-1 mb-3 rounded-2xl bg-white/[0.06]" : "rounded-full bg-white/[0.08]"} ${className}`}
        style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
      >
        {list.map((a) => {
          const on = a.id === area;
          // algo pendente numa área escondida: bolinha vermelha naquele lado da chave
          const dot = !on && items.some((i) => i.area === a.id && i.badge > 0);
          return (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => (on ? undefined : go(a.id))}
              className={`relative flex items-center justify-center font-semibold transition ${
                side ? "flex-col gap-0.5 rounded-xl py-2 text-[11.5px]" : "gap-1.5 rounded-full py-1.5 text-[12.5px]"
              } ${on ? "bg-blue-600 text-white" : "text-[#aeb4c0] hover:text-white"}`}
            >
              <span aria-hidden className={side ? "text-[17px] leading-none" : ""}>{a.icon}</span>
              {a.label}
              {dot && <span aria-label="tem pendências" className={`absolute h-2 w-2 rounded-full bg-red ${side ? "right-2 top-1.5" : "right-3 top-1"}`} />}
            </button>
          );
        })}
      </div>
      {/* barrinha no topo enquanto a tela inicial da área carrega */}
      {pending && (
        <div aria-hidden className="fixed inset-x-0 top-0 z-[80] h-[3px] overflow-hidden">
          <span className="block h-full w-1/2 bg-blue-600 motion-safe:animate-[areaBar_1s_ease-in-out_infinite]" />
        </div>
      )}
    </>
  );
}

/** Menu da lateral (computador): Painel e Notificações sempre; depois, só os itens da área escolhida. */
export function AdminSideNav() {
  const { area, items } = useAdminArea();
  const pathname = usePathname();
  const search = useSearchParams();
  const fixed = items.filter((i) => i.area === null);
  const mine = items.filter((i) => i.area === area);
  const active = activeHref(pathname, [...fixed, ...mine].map((i) => i.href), search.toString());
  const link = (i: AdminNavItem) => {
    const on = i.href === active;
    return (
      <Link
        key={i.key}
        href={i.href}
        aria-current={on ? "page" : undefined}
        className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
          on ? "bg-blue-600 text-white shadow-[0_8px_20px_-8px_rgba(0,166,237,.8)]" : "text-[#aeb4c0] hover:bg-white/5 hover:text-white"
        }`}
      >
        <span aria-hidden>{i.icon}</span>
        {i.label}
        {i.badge > 0 && <span className="ml-auto rounded-full bg-red px-[7px] py-px text-[11px] font-bold text-white">{i.badge}</span>}
      </Link>
    );
  };
  return (
    <nav aria-label="Menu do painel" className="flex flex-col">
      {fixed.map(link)}
      {mine.length > 0 && <div className="mx-3 my-2 border-t border-white/10" />}
      {mine.map(link)}
    </nav>
  );
}
