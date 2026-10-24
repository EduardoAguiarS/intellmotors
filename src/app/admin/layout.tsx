import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NavLink } from "@/components/admin/nav-link";

type Item =
  | { href: string; label: string; icon: string; module: string | null; soon?: boolean }
  | { group: string };

// soon: true = tela ainda não construída; fica fora do menu até ficar pronta
const nav: Item[] = [
  { href: "/admin", label: "Painel", icon: "📊", module: null },
  { group: "Vendas" },
  { href: "/admin/pedidos", label: "Pedidos", icon: "📦", module: "orders" },
  { href: "/admin/liberacoes", label: "Liberação de vendas", icon: "📍", module: "releases" },
  { href: "/admin/cupons", label: "Cupons", icon: "🏷️", module: "coupons" },
  { href: "/admin/clientes", label: "Clientes", icon: "👤", module: "customers" },
  { group: "Catálogo" },
  { href: "/admin/produtos", label: "Produtos", icon: "🛴", module: "products" },
  { href: "/admin/categorias", label: "Categorias", icon: "🗂️", module: "products" },
  { href: "/admin/estoque", label: "Estoque", icon: "📋", module: "inventory" },
  { href: "/admin/home", label: "Home e destaques", icon: "🖼️", module: "content" },
  { group: "Operação" },
  { href: "/admin/areas", label: "Áreas atendidas", icon: "🗺️", module: "areas" },
  { href: "/admin/suporte", label: "Suporte", icon: "🛠️", module: "support" },
  { href: "/admin/equipe", label: "Equipe e cargos", icon: "🔐", module: "staff" },
  { href: "/admin/config", label: "Configurações", icon: "⚙️", module: "settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  // Logado mas sem cargo: não é operador. Não revela que /admin existe.
  if (!staff) redirect("/");

  // contadores do menu (RLS: cada cargo só conta o que pode ver)
  const supabase = await createClient();
  const [{ count: pendingReleases }, { count: awaitingSeller }, { count: openTickets }] = await Promise.all([
    supabase.from("sale_release_requests").select("*", { count: "exact", head: true }).eq("status", "pending"),
    supabase
      .from("orders")
      .select("*", { count: "exact", head: true })
      .eq("status", "awaiting_payment")
      .eq("payment_method", "seller_direct"),
    // abertos ou com mensagem nova do cliente
    supabase.from("support_tickets").select("*", { count: "exact", head: true }).or("status.eq.open,staff_unread.eq.true"),
  ]);
  const badges: Record<string, number> = {
    "/admin/liberacoes": pendingReleases ?? 0,
    "/admin/pedidos": awaitingSeller ?? 0,
    "/admin/suporte": openTickets ?? 0,
  };

  const visible = nav.filter(
    (i) => "group" in i || (!i.soon && (!i.module || can(staff, i.module, "read")))
  );
  const links = visible.filter((i): i is Extract<Item, { href: string }> => "href" in i);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      {/* desktop */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-auto bg-ink px-3.5 py-4 text-[#c9cdd6] lg:flex">
        <Link href="/admin" className="font-display flex items-center gap-2.5 px-2.5 pb-5 text-lg font-extrabold tracking-tight text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-[#ffb45c] text-lg">⚡</span>
          <span>Intell<span className="text-brand">Motors</span></span>
        </Link>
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
              <Link href="/" className="text-[#aeb4c0] hover:text-white">Ver loja ↗</Link>
              <form action="/auth/sair" method="post">
                <button className="text-[#aeb4c0] hover:text-white">Sair</button>
              </form>
            </div>
          </div>
        </div>
      </aside>

      {/* celular */}
      <nav className="flex gap-1.5 overflow-auto bg-ink px-4 py-2.5 lg:hidden">
        {links.map((item) => (
          <NavLink key={item.href} href={item.href} pill>
            {item.label}
          </NavLink>
        ))}
      </nav>

      <main className="min-w-0 p-4 sm:p-7">{children}</main>
    </div>
  );
}
