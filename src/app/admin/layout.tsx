import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NavLink } from "@/components/admin/nav-link";
import { BrandLogo } from "@/components/brand";
import { AdminMobileNav, type MobileNavItem } from "@/components/admin/mobile-nav";
import { InstallApp } from "@/components/admin/install-app";
import { StoreSwitcher } from "@/components/admin/store-switcher";
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";
import { LogoutForm, PushOwnerSync } from "@/components/admin/push-device";

/*
 * App do painel no celular (PWA): manifesto em public/painel.webmanifest, ícones em /pwa/app-icon,
 * service worker em public/painel-sw.js. No iPhone, "apple-mobile-web-app-capable" faz abrir em
 * tela cheia e a barra de status fica translúcida sobre o topo escuro do painel.
 */
export const metadata: Metadata = {
  manifest: "/painel.webmanifest",
  appleWebApp: { capable: true, title: "Painel Intell", statusBarStyle: "black-translucent" },
  icons: { apple: "/pwa/app-icon?size=180" },
  // o Next 15 só gera "mobile-web-app-capable"; o iPhone ainda precisa da etiqueta antiga para
  // respeitar a barra de status translúcida (sem ela, a barra fica clara, separada do topo escuro)
  other: { "apple-mobile-web-app-capable": "yes" },
};
export const viewport: Viewport = {
  themeColor: "#14161A",
  viewportFit: "cover", // ocupa a tela toda no iPhone (o topo e a barra de baixo respeitam o "risco")
};

type Item =
  | { href: string; label: string; short: string; icon: string; module: string | null; soon?: boolean }
  | { group: string };

// soon: true = tela ainda não construída; fica fora do menu até ficar pronta
// short: nome curto da barra de baixo do celular
const nav: Item[] = [
  { href: "/admin", label: "Painel", short: "Início", icon: "📊", module: null },
  { href: "/admin/notificacoes", label: "Notificações", short: "Avisos", icon: "🔔", module: null },
  { group: "Vendas" },
  { href: "/admin/pedidos", label: "Pedidos", short: "Pedidos", icon: "📦", module: "orders" },
  { href: "/admin/solar", label: "Energia solar", short: "Solar", icon: "☀️", module: "solar" },
  { href: "/admin/agenda", label: "Agenda", short: "Agenda", icon: "📅", module: null },
  { href: "/admin/liberacoes", label: "Liberação de vendas", short: "Liberações", icon: "📍", module: "releases" },
  { href: "/admin/cupons", label: "Cupons", short: "Cupons", icon: "🏷️", module: "coupons" },
  { href: "/admin/clientes", label: "Clientes", short: "Clientes", icon: "👤", module: "customers" },
  { group: "Catálogo" },
  { href: "/admin/produtos", label: "Produtos", short: "Produtos", icon: "🛴", module: "products" },
  { href: "/admin/categorias", label: "Categorias", short: "Categorias", icon: "🗂️", module: "products" },
  { href: "/admin/estoque", label: "Estoque", short: "Estoque", icon: "📋", module: "inventory" },
  { href: "/admin/home", label: "Home e destaques", short: "Home", icon: "🖼️", module: "content" },
  { group: "Operação" },
  { href: "/admin/lojas", label: "Lojas", short: "Lojas", icon: "🏬", module: "stores" },
  { href: "/admin/areas", label: "Áreas atendidas", short: "Áreas", icon: "🗺️", module: "areas" },
  { href: "/admin/suporte", label: "Suporte", short: "Suporte", icon: "🛠️", module: "support" },
  { href: "/admin/equipe", label: "Equipe e cargos", short: "Equipe", icon: "🔐", module: "staff" },
  { href: "/admin/config", label: "Configurações", short: "Ajustes", icon: "⚙️", module: "settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Login do painel (/admin/entrar): sem menu e sem exigir cargo. O caminho vem do middleware.
  const pathname = (await headers()).get("x-pathname") ?? "";
  if (pathname === "/admin/entrar") {
    return (
      <div className="theme-admin min-h-screen bg-bg">
        {children}
        <InstallApp aboveNav={false} />
      </div>
    );
  }

  const staff = await getStaff();
  // Logado mas sem cargo: volta para o login do painel com o aviso (sem sair do app instalado).
  if (!staff) redirect("/admin/entrar?sem_acesso=1");

  // loja escolhida no seletor (multiloja); null = todas
  const scope = await getStoreScope(staff.user_id);
  const storeId = scope.current?.id ?? null;

  // contadores do menu (RLS: cada cargo só conta o que pode ver)
  const supabase = await createClient();
  let awaitingQuery = supabase
    .from("orders")
    .select("*", { count: "exact", head: true })
    .eq("status", "awaiting_payment")
    .eq("payment_method", "seller_direct");
  // multiloja: os contadores seguem a loja escolhida (e não contam o que a pessoa fez como cliente em outra loja)
  const storeIds = storeFilterIds(scope);
  let releasesQuery = supabase.from("sale_release_requests").select("*", { count: "exact", head: true }).eq("status", "pending");
  // abertos ou com mensagem nova do cliente
  let ticketsQuery = supabase.from("support_tickets").select("*", { count: "exact", head: true }).or("status.eq.open,staff_unread.eq.true");
  if (storeIds) {
    awaitingQuery = awaitingQuery.in("store_id", storeIds);
    releasesQuery = releasesQuery.in("store_id", storeIds);
    ticketsQuery = ticketsQuery.in("store_id", storeIds);
  }
  const [{ count: pendingReleases }, { count: awaitingSeller }, { count: openTickets }] = await Promise.all([
    releasesQuery,
    awaitingQuery,
    ticketsQuery,
  ]);
  const badges: Record<string, number> = {
    "/admin/liberacoes": pendingReleases ?? 0,
    "/admin/pedidos": awaitingSeller ?? 0,
    "/admin/suporte": openTickets ?? 0,
  };

  const allowed = nav.filter(
    (i) => "group" in i || (!i.soon && (!i.module || can(staff, i.module, "read")))
  );
  // título de grupo só aparece se houver pelo menos um item dele que a pessoa vê (ex.: vendedor sem "Catálogo")
  const visible = allowed.filter((i, idx) => {
    if (!("group" in i)) return true;
    const next = allowed[idx + 1];
    return !!next && !("group" in next);
  });
  // quem trabalha numa loja só não tem seletor: mostra a loja dele, para não haver dúvida de onde está
  const fixedStore = !scope.multi && !scope.canAll ? scope.current : null;
  // itens do celular, com o grupo de cada um (para a gaveta "Mais")
  let group = "Geral";
  const mobileItems: MobileNavItem[] = [];
  for (const i of visible) {
    if ("group" in i) group = i.group;
    else mobileItems.push({ href: i.href, label: i.label, short: i.short, icon: i.icon, group: i.href === "/admin" ? "Geral" : group, badge: badges[i.href] ?? 0 });
  }

  return (
    // theme-admin: no painel, a cor de marca é o azul do logo (ver globals.css)
    <div className="theme-admin min-h-screen bg-bg lg:grid lg:grid-cols-[256px_1fr]">
      {/* desktop */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-auto bg-ink px-3.5 py-4 text-[#c9cdd6] lg:flex">
        <Link href="/admin" aria-label="Painel Intell Solar & Motors" className="px-2.5 pb-5">
          <BrandLogo size="sm" />
        </Link>
        {scope.multi && (
          <StoreSwitcher key={storeId ?? "todas"} stores={scope.stores} currentId={storeId} canAll={scope.canAll} next={pathname || "/admin"} />
        )}
        {fixedStore && (
          <div className="px-1 pb-4">
            <span className="mb-1.5 block px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6b7080]">Loja</span>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-3 pr-2.5 text-[13.5px] font-semibold text-white">
              <span aria-hidden>🏬</span>
              <span className="min-w-0 flex-1 truncate">{fixedStore.name}</span>
            </div>
          </div>
        )}
        {visible.map((item, i) =>
          "group" in item ? (
            <div key={i} className="px-3 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-[#6b7080]">
              {item.group}
            </div>
          ) : (
            <NavLink key={item.href} href={item.href}>
              <span aria-hidden>{item.icon}</span>
              {item.label}
              {badges[item.href] > 0 && (
                <span className="ml-auto rounded-full bg-red px-[7px] py-px text-[11px] font-bold text-white">{badges[item.href]}</span>
              )}
            </NavLink>
          )
        )}
        <div className="mt-auto pt-6">
          <div className="rounded-2xl bg-white/5 p-3 text-xs">
            <b className="block text-sm text-white">{staff.display_name ?? "Operador"}</b>
            {staff.role.name}
            <div className="mt-2 flex gap-3">
              <a href="/" target="_blank" rel="noopener" className="text-[#aeb4c0] hover:text-white">Ver loja ↗</a>
              <LogoutForm>
                <button className="text-[#aeb4c0] hover:text-white">Sair</button>
              </LogoutForm>
            </div>
          </div>
        </div>
      </aside>

      {/* celular: topo compacto (o menu fica embaixo, no alcance do polegar).
          Cor #14161A = a mesma do fundo atrás da barra de status do iPhone e do theme-color: sem faixa de dois tons. */}
      <header className="sticky top-0 z-40 bg-[#14161A] pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex h-14 items-center justify-between gap-3 px-4">
          <Link href="/admin" aria-label="Painel Intell Solar & Motors">
            <BrandLogo size="xs" priority />
          </Link>
          {scope.multi ? (
            <StoreSwitcher key={storeId ?? "todas"} stores={scope.stores} currentId={storeId} canAll={scope.canAll} next={pathname || "/admin"} compact />
          ) : (
            <span className="min-w-0 truncate text-right text-[12.5px] leading-tight text-[#aeb4c0]">
              <b className="block truncate text-white">{staff.display_name ?? "Operador"}</b>
              {staff.role.name}
              {fixedStore && <> · 🏬 {fixedStore.name.replace(/^Intell\s+/i, "")}</>}
            </span>
          )}
        </div>
      </header>

      {/* espaço embaixo no celular: a barra de menu fica por cima do fim da página */}
      <main className="min-w-0 p-4 pb-[calc(96px+env(safe-area-inset-bottom))] sm:p-7 sm:pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-7">
        {children}
      </main>

      <AdminMobileNav items={mobileItems} name={staff.display_name ?? "Operador"} role={staff.role.name} />
      <InstallApp />
      {/* notificações deste aparelho acompanham quem está logado (trocar de conta no mesmo celular) */}
      <PushOwnerSync userId={staff.user_id} />
    </div>
  );
}
