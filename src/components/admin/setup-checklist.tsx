import Link from "next/link";
import type { Staff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { DASH_COLORS, ProgressRow } from "./dash";

type Item = { done: boolean; icon: string; text: string; href: string };

/**
 * "Configure a sua loja" (09/12/2026): checklist do Superadmin no Painel, marcado sozinho conforme o cadastro avança.
 * Some quando tudo estiver pronto.
 */
export async function SetupChecklist({ staff }: { staff: Staff }) {
  if (!staff.role.is_superadmin) return null;
  const db = createServiceClient();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact" as const, head: true };
  const [stores, areas, cats, prods, imgs, kits, stock, team, questions, banners, goals] = await Promise.all([
    db.from("stores").select("id, cnpj, cep").eq("active", true).then((r) => r.data ?? []),
    count(db.from("service_areas").select("*", head)),
    count(db.from("categories").select("*", head)),
    count(db.from("products").select("*", head).eq("active", true)),
    count(db.from("product_images").select("*", head)),
    count(db.from("kit_items").select("*", head)),
    count(db.from("store_stock").select("*", head).gt("stock", 0)),
    count(db.from("staff_users").select("*", head).eq("active", true)),
    count(db.from("solar_questions").select("*", head)),
    count(db.from("banners").select("*", head)),
    count(db.from("store_goals").select("*", head)),
  ]);
  const items: Item[] = [
    { done: stores.length > 0 && stores.every((s) => s.cnpj && s.cep), icon: "🏬", text: "Lojas com CNPJ, endereço e horário", href: "/admin/lojas" },
    { done: areas > 0, icon: "🗺️", text: "Áreas atendidas e frete", href: "/admin/areas" },
    { done: cats > 0, icon: "🗂️", text: "Categorias", href: "/admin/categorias" },
    { done: prods > 0 && imgs > 0, icon: "🛴", text: "Produtos com fotos", href: "/admin/produtos" },
    { done: kits > 0, icon: "🔆", text: "Kits solares com as peças", href: "/admin/produtos" },
    { done: stock > 0, icon: "📋", text: "Estoque inicial (com a NF de compra)", href: "/admin/estoque" },
    { done: team > 1, icon: "👥", text: "Equipe convidada, com cargos", href: "/admin/equipe" },
    { done: questions > 0, icon: "📝", text: "Perguntas do formulário solar", href: "/admin/solar/perguntas" },
    { done: banners > 0, icon: "🖼️", text: "Banners da home", href: "/admin/home" },
    { done: goals > 0, icon: "🎯", text: "Metas do mês", href: "/admin/metas" },
  ];
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return null;
  return (
    <section id="configure-loja" className="mb-5 rounded-2xl bg-white p-5 ring-1 ring-line sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold">🚀 Configure a sua loja</h2>
        <span className="text-[13px] text-muted">{done} de {items.length} prontos</span>
      </div>
      <div className="mt-2">
        <ProgressRow label="Cadastro para começar a vender" pct={(done / items.length) * 100} color={DASH_COLORS.orange} />
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.text}>
            <Link
              href={`${i.href}${i.href.includes("?") ? "&" : "?"}guia=1`}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] ring-1 ${i.done ? "bg-green/5 text-muted ring-green/20" : "bg-white ring-line hover:ring-line-2"}`}
            >
              <span aria-hidden>{i.done ? "✅" : i.icon}</span>
              <span className={i.done ? "line-through" : "font-medium"}>{i.text}</span>
              {!i.done && <span className="ml-auto text-blue-700" aria-hidden>→</span>}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">Cada item se marca sozinho quando o cadastro existe. O quadro some quando tudo estiver pronto.</p>
    </section>
  );
}
