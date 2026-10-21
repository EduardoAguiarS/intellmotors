import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";

const nav = [
  { href: "/admin", label: "📊 Painel", module: null },
  { group: "Vendas" },
  { href: "/admin/pedidos", label: "📦 Pedidos", module: "orders" },
  { href: "/admin/liberacoes", label: "📍 Liberação de vendas", module: "releases" },
  { href: "/admin/cupons", label: "🏷️ Cupons", module: "coupons" },
  { href: "/admin/clientes", label: "👤 Clientes", module: "customers" },
  { group: "Catálogo" },
  { href: "/admin/produtos", label: "🛴 Produtos", module: "products" },
  { href: "/admin/estoque", label: "📊 Estoque", module: "inventory" },
  { href: "/admin/home", label: "🖼️ Home e destaques", module: "content" },
  { group: "Operação" },
  { href: "/admin/areas", label: "🗺️ Áreas atendidas", module: "areas" },
  { href: "/admin/suporte", label: "🛠️ Suporte", module: "support" },
  { href: "/admin/equipe", label: "🔐 Equipe e cargos", module: "staff" },
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  // Logado mas sem cargo: não é operador. Não revela que /admin existe.
  if (!staff) redirect("/");

  return (
    <div className="grid min-h-screen grid-cols-[256px_1fr]">
      <aside className="sticky top-0 h-screen overflow-auto bg-ink p-4 text-[#c9cdd6]">
        <div className="font-display px-2 pb-5 text-lg font-extrabold text-white">
          Intell<span className="text-brand">Motors</span>
        </div>
        {nav.map((item, i) =>
          "group" in item ? (
            <div key={i} className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-[#6b7080]">{item.group}</div>
          ) : item.module && !can(staff, item.module, "read") ? null : (
            <Link key={item.href} href={item.href} className="block rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-white/5 hover:text-white">
              {item.label}
            </Link>
          )
        )}
        <div className="mt-6 rounded-xl bg-white/5 p-3 text-xs">
          <b className="block text-white">{staff.display_name ?? "Operador"}</b>
          {staff.role.name}
        </div>
      </aside>
      <main className="p-7">{children}</main>
    </div>
  );
}
