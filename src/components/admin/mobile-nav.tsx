"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { OPEN_INSTALL_EVENT, isStandaloneApp } from "./install-app";
import { LogoutForm } from "./push-device";
import { useAdminArea } from "./admin-area";
import { ADMIN_AREAS, AREA_PRIMARY } from "@/lib/admin-area";

/*
 * Navegação do painel no celular (some a partir de 1024 px, onde a lateral aparece).
 * Barra fixa embaixo, ao alcance do polegar: as 4 telas mais usadas (conforme o cargo) + "Mais",
 * que abre uma gaveta com o resto do menu, "Ver loja", "Instalar app" e "Sair".
 * Respeita a área do "risco" do iPhone (safe-area) quando aberto como app.
 */

export type MobileNavItem = { href: string; label: string; short: string; icon: string; group: string; badge: number };

/* barra de baixo: as telas mais usadas da área escolhida (AREA_PRIMARY em lib/admin-area); o que o cargo não vê é pulado */

const isActive = (pathname: string, href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="absolute -right-2 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red px-1 text-[10.5px] font-bold text-white ring-2 ring-white">
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function AdminMobileNav({ name, role }: { name: string; role: string }) {
  const pathname = usePathname();
  // painel por área (ROADMAP A4): Início e Avisos sempre; o resto, só da área escolhida
  const { area, items: all } = useAdminArea();
  const areaInfo = ADMIN_AREAS.find((a) => a.id === area);
  const items: MobileNavItem[] = all
    .filter((i) => i.area === null || i.area === area)
    .map((i) => ({ href: i.href, label: i.label, short: i.short, icon: i.icon, group: i.area === null ? "Início" : (areaInfo?.icon ?? "") + " " + (areaInfo?.label ?? ""), badge: i.badge }));
  const [open, setOpen] = useState(false);
  const [standalone, setStandalone] = useState(false);

  useEffect(() => setStandalone(isStandaloneApp()), []);
  useEffect(() => setOpen(false), [pathname]);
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

  const primary = AREA_PRIMARY[area].map((h) => items.find((i) => i.href === h)).filter((i): i is MobileNavItem => !!i).slice(0, 4);
  const rest = items.filter((i) => !primary.includes(i));
  const restBadge = rest.reduce((s, i) => s + i.badge, 0);
  const restActive = rest.some((i) => isActive(pathname, i.href));
  const groups = [...new Set(rest.map((i) => i.group))];

  const tab = "relative flex flex-1 flex-col items-center justify-center gap-0.5 pt-2 pb-1.5 text-[11px] font-medium transition";

  return (
    <>
      {/* barra de baixo */}
      <nav
        aria-label="Menu do painel"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-black/[.08] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <div className="mx-auto flex max-w-xl">
          {primary.map((i) => {
            const on = isActive(pathname, i.href);
            return (
              <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`${tab} ${on ? "text-blue-700" : "text-muted"}`}>
                <span className={`relative flex h-8 w-12 items-center justify-center rounded-full text-[20px] transition ${on ? "bg-blue-50" : ""}`}>
                  <span aria-hidden>{i.icon}</span>
                  <Badge n={i.badge} />
                </span>
                {i.short}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            className={`${tab} ${restActive ? "text-blue-700" : "text-muted"}`}
          >
            <span className={`relative flex h-8 w-12 items-center justify-center rounded-full text-[20px] ${restActive ? "bg-blue-50" : ""}`}>
              <span aria-hidden>☰</span>
              <Badge n={restBadge} />
            </span>
            Mais
          </button>
        </div>
      </nav>

      {/* gaveta "Mais" */}
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end bg-black/45 motion-safe:animate-[loaderIn_.15s_ease-out] lg:hidden" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="Menu completo"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] w-full overflow-y-auto rounded-t-[28px] bg-white px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 motion-safe:animate-[sheetUp_.28s_cubic-bezier(.2,.8,.2,1)]"
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
            <div className="mb-3 flex items-center justify-between px-1">
              <div className="min-w-0">
                <b className="block truncate text-[15px]">{name}</b>
                <span className="text-[13px] text-muted">{role}</span>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full bg-bg text-[20px] text-muted">
                ×
              </button>
            </div>

            {groups.map((g) => (
              <div key={g} className="mt-3">
                <div className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">{g}</div>
                <div className="grid grid-cols-2 gap-2">
                  {rest
                    .filter((i) => i.group === g)
                    .map((i) => {
                      const on = isActive(pathname, i.href);
                      return (
                        <Link
                          key={i.href}
                          href={i.href}
                          className={`relative flex min-h-[56px] items-center gap-2.5 rounded-2xl px-3 py-2.5 text-[14px] font-medium ${
                            on ? "bg-blue-50 text-blue-700" : "bg-bg text-ink"
                          }`}
                        >
                          <span aria-hidden className="text-[19px]">{i.icon}</span>
                          <span className="min-w-0 flex-1 leading-tight">{i.label}</span>
                          {i.badge > 0 && (
                            <span className="rounded-full bg-red px-1.5 py-px text-[11px] font-bold text-white">{i.badge}</span>
                          )}
                        </Link>
                      );
                    })}
                </div>
              </div>
            ))}

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line-2 pt-4">
              {!standalone && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    window.dispatchEvent(new Event(OPEN_INSTALL_EVENT));
                  }}
                  className="col-span-2 flex items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-[14px] font-semibold text-white"
                >
                  📲 Instalar o app no celular
                </button>
              )}
              {/* a loja abre no navegador: o app do painel fica só no painel */}
              <a href="/" target="_blank" rel="noopener" className="flex items-center justify-center rounded-2xl bg-bg py-3 text-[14px] font-medium text-ink">
                Ver loja ↗
              </a>
              <LogoutForm className="flex">
                <button className="flex-1 rounded-2xl bg-bg py-3 text-[14px] font-medium text-red">Sair</button>
              </LogoutForm>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
