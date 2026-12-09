import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getStoreScope, shortStoreName, storeFilterIds } from "@/lib/admin-store";
import { brl } from "@/lib/format";
import { PageHeader } from "@/components/admin/ui";
import { DASH_COLORS, DashCard, ProgressRow } from "@/components/admin/dash";

export const metadata = { title: "Visão das lojas" };

const TZ = "America/Sao_Paulo";
const DAY = 86400000;
const PAID = ["paid", "preparing", "ready_for_pickup", "out_for_delivery", "delivered"];

type Person = { user_id: string; display_name: string | null; all_stores: boolean | null; role: { name: string; is_superadmin: boolean } | null };
type StockRow = { store_id: string; variant_id: string; stock: number; reserved: number; variant: { name: string; product: { name: string; active: boolean } | null } | null };
type Todo = { n: number; icon: string; text: string; href: string; tone: string };

const TONE: Record<string, string> = { bad: "text-red", warn: "text-[#8a5a00]", info: "text-blue-800" };

/**
 * Visão das lojas (08/12/2026): as lojas lado a lado (vendas do dia e do mês, meta e ritmo), o que cada uma tem a
 * fazer hoje, a equipe de cada loja com as vendas do mês e o estoque comparado (o que falta numa e sobra em outra).
 * Só para gestor (ver metas, vendas, salário e comissão da equipe), nas lojas que ele acessa.
 */
export default async function VisaoLojasPage() {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");
  if (!can(staff, "staff", "team")) redirect("/admin");
  const scope = await getStoreScope(staff.user_id);
  const ids = storeFilterIds(scope);
  const stores = scope.stores.filter((s) => s.active !== false && (!ids || ids.includes(s.id)));
  const sids = stores.map((s) => s.id);
  const db = createServiceClient();

  const now = new Date();
  const today = now.toLocaleDateString("sv-SE", { timeZone: TZ });
  const todayStart = new Date(`${today}T00:00:00-03:00`);
  const tomorrow = new Date(todayStart.getTime() + DAY);
  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00-03:00`);
  const elapsed = Number(today.slice(8, 10)) / new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
  const monthLabel = now.toLocaleDateString("pt-BR", { timeZone: TZ, month: "long" });

  const [o, w, open, novos, ap, parts, goals, people, access, stock] = await Promise.all([
    db.from("orders").select("store_id, total_cents, status, paid_at, created_at, seller_id").in("store_id", sids).gte("created_at", new Date(monthStart.getTime() - 15 * DAY).toISOString()).limit(5000),
    db.from("solar_quotes").select("store_id, closed_cents, closed_at, handled_by").in("store_id", sids).eq("status", "won").gte("closed_at", monthStart.toISOString()).limit(5000),
    db.from("orders").select("store_id, status").in("store_id", sids).in("status", ["paid", "preparing", "ready_for_pickup", "out_for_delivery"]).limit(5000),
    db.from("solar_quotes").select("store_id").in("store_id", sids).eq("status", "new").is("handled_by", null).limit(5000),
    db.from("appointments").select("store_id, status, starts_at, ends_at").in("store_id", sids).neq("status", "cancelado").gte("starts_at", new Date(now.getTime() - 14 * DAY).toISOString()).lt("starts_at", tomorrow.toISOString()).limit(2000),
    db.from("solar_quote_parts").select("store_id, quote_id, needed, reserved").in("store_id", sids).eq("status", "reservado").limit(5000),
    db.from("store_goals").select("store_id, mobilidade_cents, solar_cents").in("store_id", sids),
    db.from("staff_users").select("user_id, display_name, all_stores, role:roles(name, is_superadmin)").eq("active", true),
    db.from("staff_store_access").select("user_id, store_id").in("store_id", sids),
    db.from("store_stock").select("store_id, variant_id, stock, reserved, variant:product_variants(name, product:products(name, active))").in("store_id", sids).limit(10000),
  ]);

  // vendas do mês: Mobilidade pela data do pagamento, Solar pela data do fechamento
  const at = (x: { paid_at: string | null; created_at: string | null }) => new Date(x.paid_at ?? x.created_at ?? 0);
  const paid = (o.data ?? []).filter((x) => PAID.includes(x.status) && at(x) >= monthStart);
  const wins = (w.data ?? []).filter((x) => x.closed_at);
  const per = new Map(stores.map((s) => [s.id, { today: 0, month: 0, toSep: 0, toDeliver: 0, novos: 0, apToday: 0, late: 0, buyQuotes: new Set<string>(), buyUnits: 0 }]));
  for (const x of paid) {
    const p = per.get(x.store_id);
    if (!p) continue;
    p.month += x.total_cents;
    if (at(x) >= todayStart) p.today += x.total_cents;
  }
  for (const x of wins) {
    const p = per.get(x.store_id);
    if (!p) continue;
    p.month += x.closed_cents ?? 0;
    if (new Date(x.closed_at!) >= todayStart) p.today += x.closed_cents ?? 0;
  }
  for (const x of open.data ?? []) {
    const p = per.get(x.store_id);
    if (p && (x.status === "paid" || x.status === "preparing")) p.toSep++;
    else if (p) p.toDeliver++;
  }
  for (const x of novos.data ?? []) {
    const p = per.get(x.store_id);
    if (p) p.novos++;
  }
  for (const x of ap.data ?? []) {
    const p = per.get(x.store_id);
    if (!p) continue;
    if (new Date(x.starts_at) >= todayStart && x.status !== "concluido") p.apToday++;
    if ((x.status === "agendado" || x.status === "em_andamento") && new Date(x.ends_at) < now) p.late++;
  }
  for (const x of parts.data ?? []) {
    const p = per.get(x.store_id);
    if (!p || x.reserved >= x.needed) continue;
    p.buyQuotes.add(x.quote_id);
    p.buyUnits += x.needed - x.reserved;
  }

  // equipe: quem acessa cada loja e o que vendeu nela no mês
  const ppl = (people.data ?? []) as unknown as Person[];
  const sales = new Map<string, { n: number; v: number }>();
  const addSale = (store: string, user: string | null, v: number) => {
    if (!user) return;
    const k = `${store}|${user}`;
    const c = sales.get(k) ?? { n: 0, v: 0 };
    sales.set(k, { n: c.n + 1, v: c.v + v });
  };
  for (const x of paid) addSale(x.store_id, x.seller_id, x.total_cents);
  for (const x of wins) addSale(x.store_id, x.handled_by, x.closed_cents ?? 0);
  const everywhere = ppl.filter((p) => p.all_stores || p.role?.is_superadmin);
  const teamOf = (sid: string) =>
    ppl.filter((p) => !p.all_stores && !p.role?.is_superadmin && (access.data ?? []).some((a) => a.user_id === p.user_id && a.store_id === sid));
  const nameOf = (p: Person) => p.display_name?.trim() || "Sem nome";

  // estoque comparado: o que acabou numa loja e tem em outra
  const byVar = new Map<string, { name: string; av: Map<string, number> }>();
  for (const r of (stock.data ?? []) as unknown as StockRow[]) {
    if (r.variant?.product?.active === false) continue;
    const name = `${r.variant?.product?.name ?? "Produto"}${r.variant && r.variant.name !== "Padrão" ? ` · ${r.variant.name}` : ""}`;
    const e = byVar.get(r.variant_id) ?? { name, av: new Map<string, number>() };
    e.av.set(r.store_id, r.stock - r.reserved);
    byVar.set(r.variant_id, e);
  }
  const unbalanced = [...byVar.entries()]
    .map(([id, e]) => ({ id, name: e.name, vals: stores.map((s) => e.av.get(s.id) ?? 0) }))
    .filter((x) => stores.length > 1 && Math.min(...x.vals) <= 0 && Math.max(...x.vals) > 0)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .slice(0, 60);

  return (
    <>
      <PageHeader title="Visão das lojas" desc={`Como cada loja está hoje e em ${monthLabel}: vendas, meta, o que fazer, equipe e estoque.`} />

      <div className="mb-5 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {stores.map((s) => {
          const p = per.get(s.id)!;
          const g = (goals.data ?? []).find((x) => x.store_id === s.id);
          const goal = (g?.mobilidade_cents ?? 0) + (g?.solar_cents ?? 0);
          const todo: Todo[] = [
            { n: p.late, icon: "⏰", text: "compromisso(s) atrasado(s)", href: "/admin/agenda", tone: "bad" },
            { n: p.buyQuotes.size, icon: "🛒", text: `pedido(s) aguardando material · comprar ${p.buyUnits}`, href: "/admin/estoque#comprar", tone: "warn" },
            { n: p.novos, icon: "☀️", text: "orçamento(s) novo(s) sem responsável", href: "/admin/solar?aba=new", tone: "info" },
            { n: p.toSep, icon: "📦", text: "pedido(s) para separar", href: "/admin/pedidos", tone: "info" },
            { n: p.toDeliver, icon: "🚚", text: "pedido(s) para entregar ou retirar", href: "/admin/pedidos", tone: "info" },
            { n: p.apToday, icon: "📅", text: "compromisso(s) hoje", href: "/admin/agenda", tone: "info" },
          ].filter((t) => t.n > 0);
          return (
            <section key={s.id} className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
              <h3 className="font-display text-[16px] font-bold">🏬 {shortStoreName(s.name)}</h3>
              {s.city && <p className="text-xs text-muted">{s.city}</p>}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[12px] text-muted">Vendas hoje</p>
                  <p className="font-display text-[20px] font-extrabold tracking-tight">{brl(p.today)}</p>
                </div>
                <div>
                  <p className="text-[12px] text-muted">Em {monthLabel}</p>
                  <p className="font-display text-[20px] font-extrabold tracking-tight">{brl(p.month)}</p>
                </div>
              </div>
              <div className="mt-3">
                {goal > 0 ? (
                  <ProgressRow
                    label="Meta do mês"
                    pct={(p.month / goal) * 100}
                    color={DASH_COLORS.blue}
                    right={`${Math.round((p.month / goal) * 100)}% · ritmo ${Math.round((p.month / elapsed / goal) * 100)}%`}
                  />
                ) : (
                  <p className="text-xs text-muted">Sem meta definida para o mês.</p>
                )}
              </div>
              <h4 className="mt-4 text-[12px] font-semibold uppercase tracking-wide text-muted">A fazer</h4>
              {todo.length === 0 ? (
                <p className="mt-1 text-[13px] text-muted">Nada pendente. ✅</p>
              ) : (
                <ul className="mt-1 space-y-1 text-[13.5px]">
                  {todo.map((t) => (
                    <li key={t.text}>
                      <Link href={t.href} className={`hover:underline ${TONE[t.tone]}`}>
                        <span aria-hidden>{t.icon}</span> <b>{t.n}</b> {t.text}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-2">
        <DashCard title={`Equipe por loja · ${monthLabel}`}>
          <table className="rtable w-full text-sm">
            <thead>
              <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                <th className="py-2 pr-3">Pessoa</th>
                <th className="py-2 pr-3 text-right">Vendas</th>
                <th className="py-2 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((s) => {
                const team = teamOf(s.id);
                return [
                  <tr key={`h${s.id}`} className="border-t border-line-2">
                    <td colSpan={3} data-main="" className="pt-3 pb-1 text-[12px] font-semibold uppercase tracking-wide text-muted">
                      🏬 {shortStoreName(s.name)}
                    </td>
                  </tr>,
                  ...(team.length === 0
                    ? [
                        <tr key={`e${s.id}`}>
                          <td colSpan={3} className="py-1 text-[13px] text-muted">Ninguém com acesso só a esta loja.</td>
                        </tr>,
                      ]
                    : team.map((p) => {
                        const x = sales.get(`${s.id}|${p.user_id}`);
                        return (
                          <tr key={`${s.id}${p.user_id}`}>
                            <td data-main="" className="py-1.5 pr-3">
                              {nameOf(p)} <span className="text-xs text-muted">· {p.role?.name ?? ""}</span>
                            </td>
                            <td data-label="Vendas" className="py-1.5 pr-3 text-right">{x?.n ?? 0}</td>
                            <td data-label="Valor" className="py-1.5 text-right">{brl(x?.v ?? 0)}</td>
                          </tr>
                        );
                      })),
                ];
              })}
              {everywhere.length > 0 && (
                <tr className="border-t border-line-2">
                  <td colSpan={3} className="pt-3 text-[12.5px] text-muted">
                    Com acesso a todas as lojas: {everywhere.map(nameOf).join(", ")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </DashCard>

        {stores.length > 1 && (
          <DashCard title="Estoque comparado" right="acabou numa loja e tem em outra">
            {unbalanced.length === 0 ? (
              <p className="text-[13px] text-muted">Nenhum produto em falta numa loja com sobra em outra. ✅</p>
            ) : (
              <table className="rtable w-full text-sm">
                <thead>
                  <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                    <th className="py-2 pr-3">Produto</th>
                    {stores.map((s) => (
                      <th key={s.id} className="py-2 pr-3 text-right">{shortStoreName(s.name)}</th>
                    ))}
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {unbalanced.map((x) => (
                    <tr key={x.id} className="border-t border-line-2">
                      <td data-main="" className="py-1.5 pr-3">{x.name}</td>
                      {x.vals.map((v, i) => (
                        <td key={stores[i].id} data-label={shortStoreName(stores[i].name)} className={`py-1.5 pr-3 text-right ${v <= 0 ? "font-semibold text-red" : ""}`}>
                          {v}
                        </td>
                      ))}
                      <td className="py-1.5 text-right">
                        <Link href={`/admin/estoque?transferir=${x.id}#formulario`} className="text-[12.5px] font-medium text-blue-700 hover:underline">
                          Transferir
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DashCard>
        )}
      </div>
    </>
  );
}
