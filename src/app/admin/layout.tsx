import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { mfaRequired } from "@/lib/mfa";
import { createClient } from "@/lib/supabase/server";
import { AdminAreaProvider, AdminAreaSwitch, AdminSideNav, type AdminNavItem } from "@/components/admin/admin-area";
import { ADMIN_AREA_COOKIE, type AdminArea } from "@/lib/admin-area";
import { BrandLogo } from "@/components/brand";
import { AdminMobileNav } from "@/components/admin/mobile-nav";
import { ScrollKeeper } from "@/components/admin/scroll-keeper";
import { AdminTourGate } from "@/components/admin/admin-tour-gate";
import { SetupChecklist } from "@/components/admin/setup-checklist";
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

type Item = { href: string; label: string; short: string; icon: string; module: string | null; area: AdminArea | null; soon?: boolean };

// Painel por área (ROADMAP A4): área null = aparece nas três (Painel e Notificações).
// Produtos, Categorias e Home aparecem em Solar e em Mobilidade, com o nome de cada área.
// soon: true = tela ainda não construída; short: nome curto da barra de baixo do celular
const nav: Item[] = [
  { href: "/admin", label: "Painel", short: "Início", icon: "📊", module: null, area: null },
  { href: "/admin/notificacoes", label: "Notificações", short: "Avisos", icon: "🔔", module: null, area: null },
  // ☀️ Solar
  { href: "/admin/solar", label: "Orçamentos", short: "Orçamentos", icon: "☀️", module: "solar", area: "solar" },
  { href: "/admin/agenda", label: "Agenda", short: "Agenda", icon: "📅", module: "agenda", area: "solar" },
  { href: "/admin/produtos", label: "Kits", short: "Kits", icon: "🔆", module: "products", area: "solar" },
  { href: "/admin/produtos?tipo=pecas", label: "Peças e materiais", short: "Peças", icon: "🔩", module: "products", area: "solar" },
  { href: "/admin/estoque", label: "Estoque de peças", short: "Estoque", icon: "📋", module: "inventory", area: "solar" },
  { href: "/admin/categorias", label: "Categorias de kits", short: "Categorias", icon: "🗂️", module: "products", area: "solar" },
  { href: "/admin/solar/perguntas", label: "Perguntas do formulário", short: "Perguntas", icon: "📝", module: "solar", area: "solar" },
  { href: "/admin/relatorios", label: "Relatórios", short: "Relatórios", icon: "📈", module: "solar", area: "solar" },
  { href: "/admin/home", label: "Home solar: banners e kits", short: "Home", icon: "🖼️", module: "content", area: "solar" },
  // 🛵 Mobilidade
  { href: "/admin/pedidos", label: "Pedidos", short: "Pedidos", icon: "📦", module: "orders", area: "mobilidade" },
  { href: "/admin/liberacoes", label: "Liberação de vendas", short: "Liberações", icon: "📍", module: "releases", area: "mobilidade" },
  { href: "/admin/cupons", label: "Cupons", short: "Cupons", icon: "🏷️", module: "coupons", area: "mobilidade" },
  { href: "/admin/produtos", label: "Produtos", short: "Produtos", icon: "🛴", module: "products", area: "mobilidade" },
  { href: "/admin/categorias", label: "Categorias", short: "Categorias", icon: "🗂️", module: "products", area: "mobilidade" },
  { href: "/admin/estoque", label: "Estoque", short: "Estoque", icon: "📋", module: "inventory", area: "mobilidade" },
  { href: "/admin/relatorios", label: "Relatórios", short: "Relatórios", icon: "📈", module: "orders", area: "mobilidade" },
  { href: "/admin/home", label: "Home e destaques", short: "Home", icon: "🖼️", module: "content", area: "mobilidade" },
  // ⚙️ Geral
  { href: "/admin/relatorios", label: "Relatórios", short: "Relatórios", icon: "📈", module: "orders", area: "geral" },
  { href: "/admin/metas", label: "Metas do mês", short: "Metas", icon: "🎯", module: "stores", area: "geral" },
  { href: "/admin/desempenho", label: "Desempenho", short: "Desempenho", icon: "🏆", module: null, area: "geral" },
  { href: "/admin/visao-lojas", label: "Visão das lojas", short: "Lojas", icon: "🗺️", module: "staff", area: "geral" },
  { href: "/admin/erros", label: "Erros do site", short: "Erros", icon: "🧯", module: "settings", area: "geral" },
  { href: "/admin/seguranca", label: "Duas etapas", short: "2 etapas", icon: "🔐", module: null, area: "geral" },
  { href: "/admin?tour=1", label: "Ver o tour", short: "Tour", icon: "🧭", module: null, area: "geral" },
  { href: "/admin/clientes", label: "Clientes", short: "Clientes", icon: "👤", module: "customers", area: "geral" },
  { href: "/admin/suporte", label: "Suporte", short: "Suporte", icon: "🛠️", module: "support", area: "geral" },
  { href: "/admin/lojas", label: "Lojas", short: "Lojas", icon: "🏬", module: "stores", area: "geral" },
  { href: "/admin/areas", label: "Áreas atendidas", short: "Áreas", icon: "🗺️", module: "areas", area: "geral" },
  { href: "/admin/equipe", label: "Equipe e cargos", short: "Equipe", icon: "🔐", module: "staff", area: "geral" },
  { href: "/admin/config", label: "Configurações", short: "Ajustes", icon: "⚙️", module: "settings", area: "geral" },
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

  // verificação em duas etapas (S2, 08/12/2026): quem ativou confirma o código; para os cargos de gestão é obrigatória
  if (pathname !== "/admin/seguranca") {
    const { data: aal } = await (await createClient()).auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect("/admin/seguranca?verificar=1");
    if (mfaRequired(staff) && aal?.nextLevel !== "aal2") redirect("/admin/seguranca?ativar=1");
  }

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
  const [{ count: pendingReleases }, { count: awaitingSeller }, { count: openTickets }, { count: myAppointments }] = await Promise.all([
    releasesQuery,
    awaitingQuery,
    ticketsQuery,
    // agenda: também aparece para quem foi escalado em algum compromisso (mesmo sem a área "Agenda" no cargo)
    supabase.from("appointment_staff").select("*", { count: "exact", head: true }).eq("user_id", staff.user_id),
  ]);
  const badges: Record<string, number> = {
    "/admin/liberacoes": pendingReleases ?? 0,
    "/admin/pedidos": awaitingSeller ?? 0,
    "/admin/suporte": openTickets ?? 0,
  };

  const allowed = nav.filter(
    (i) => !i.soon && (i.href === "/admin/agenda" ? can(staff, "agenda", "read") || (myAppointments ?? 0) > 0 : !i.module || can(staff, i.module, "read"))
  );
  // áreas que o cargo vê (pelo menos uma tela); com uma só, a chave nem aparece
  const areas = (["solar", "mobilidade", "geral"] as const).filter((a) => allowed.some((i) => i.area === a));
  const fallbackArea: AdminArea = areas.includes("mobilidade") ? "mobilidade" : areas[0] ?? "geral";
  const cookieArea = (await cookies()).get(ADMIN_AREA_COOKIE)?.value ?? null;
  const navItems: AdminNavItem[] = allowed.map((i) => ({
    key: (i.area ?? "fixo") + ":" + i.href, href: i.href, label: i.label, short: i.short, icon: i.icon, area: i.area, badge: badges[i.href] ?? 0,
  }));
  // quem trabalha numa loja só não tem seletor: mostra a loja dele, para não haver dúvida de onde está
  const fixedStore = !scope.multi && !scope.canAll ? scope.current : null;

  return (
    // theme-admin: no painel, a cor de marca é o azul do logo (ver globals.css)
    <AdminAreaProvider initial={cookieArea} fallback={fallbackArea} areas={[...areas]} items={navItems}>
    <div className="theme-admin min-h-screen bg-bg lg:grid lg:grid-cols-[256px_1fr]">
      {/* desktop */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-auto bg-ink px-3.5 py-4 text-[#c9cdd6] lg:flex">
        <Link href="/admin" aria-label="Painel Intellsolar Motors" className="px-2.5 pb-5">
          <BrandLogo size="sm" dark />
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
        <AdminAreaSwitch />
        <AdminSideNav />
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
          <Link href="/admin" aria-label="Painel Intellsolar Motors">
            <BrandLogo size="xs" priority dark />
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
        {/* celular: chave da área embaixo do logo */}
        <AdminAreaSwitch variant="top" className="mx-4 mb-4" />
      </header>

      {/* espaço embaixo no celular: a barra de menu fica por cima do fim da página */}
      <main className="min-w-0 p-4 pb-[calc(96px+env(safe-area-inset-bottom))] sm:p-7 sm:pb-[calc(96px+env(safe-area-inset-bottom))] lg:pb-7">
            {/* onboarding (09/12/2026): boas-vindas da equipe e checklist do Superadmin, no Painel */}
            {pathname === "/admin" && (
              <>
                <SetupChecklist staff={staff} />
              </>
            )}
        {children}
      </main>

      <AdminMobileNav name={staff.display_name ?? "Operador"} role={staff.role.name} />
      <ScrollKeeper />
      <AdminTourGate staff={staff} pathname={pathname} />
      <InstallApp />
      {/* notificações deste aparelho acompanham quem está logado (trocar de conta no mesmo celular) */}
      <PushOwnerSync userId={staff.user_id} />
    </div>
    </AdminAreaProvider>
  );
}
