import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { SOLAR_CUSTOMER_TYPES } from "@/lib/solar";
import { MOVEMENT_LABEL } from "@/lib/inventory";
import { TICKET_TYPE } from "@/lib/support";
import { durationLabel, median, staleStock, type StockAgeRow } from "@/lib/report-stats";
import { getStoreScope, shortStoreName, storeFilterIds } from "@/lib/admin-store";
import { getAdminAreaCookie } from "@/lib/admin-area-server";
import { REPORT_PRESETS, reportRange } from "@/lib/report-period";
import { PageHeader, btn, inputCls } from "@/components/admin/ui";
import { ReportTools } from "@/components/admin/report-tools";
import { AreaChart, DASH_COLORS, DashCard, Legend, Sparkline } from "@/components/admin/dash";

/*
 * Relatórios (pedido de 24/11/2026): geral, mobilidade e energia solar, por período e loja.
 * Mobilidade: pedidos pagos (paid_at, ou created_at se faltar). Custo das mercadorias = custo médio gravado em cada
 * saída de venda (inventory_movements.unit_cost_cents, 0059), só para quem tem a área "Custo e margem".
 * Solar: valores da venda (0062): fechado no período pelo closed_at; recebidos pelo created_at.
 */

export const metadata = { title: "Relatórios" };

const PAID = ["paid", "preparing", "ready_for_pickup", "out_for_delivery", "delivered"];

type Order = {
  id: string;
  store_id: string;
  status: string;
  subtotal_cents: number;
  discount_cents: number;
  pix_discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  payment_method: PaymentMethod | null;
  channel: string;
  paid_at: string | null;
  created_at: string | null;
  coupon_id: string | null;
  coupon: { code: string } | null;
  seller_id: string | null;
  items: {
    variant_id: string;
    quantity: number;
    unit_price_cents: number;
    product_name: string;
    variant: { product: { category: { name: string } | null } | null } | null;
  }[];
};

type Quote = {
  id: string;
  created_at: string;
  status: string;
  customer_type: string;
  store_id: string;
  handled_by: string | null;
  source: string;
  proposal_cents: number | null;
  closed_cents: number | null;
  closed_at: string | null;
  system_kwp: number | null;
  lost_reason: string | null;
  first_response_at: string | null;
};

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
const pct = (n: number) => `${Math.round(n * 100)}%`;
const fmtDay = (s: string) => s.split("-").reverse().join("/");
const kwpTxt = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kWp`;
const add = <K,>(m: Map<K, { n: number; v: number }>, k: K, v: number) => {
  const c = m.get(k) ?? { n: 0, v: 0 };
  m.set(k, { n: c.n + 1, v: c.v + v });
};

/** Indicador no visual novo (08/12/2026): valor grande e, quando houver, a linha de tendência do período. */
function Kpi({
  label, value, sub, tone = "", spark, color,
}: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; spark?: number[]; color?: string }) {
  return (
    <div data-report-kpi={label} className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <span className="block text-[13px] text-muted">{label}</span>
      <b className={`mt-1 block font-display text-[24px] font-extrabold tracking-tight ${tone}`}>{value}</b>
      {sub && <span className="block text-xs text-muted">{sub}</span>}
      {spark && spark.some((v) => v > 0) && <Sparkline points={spark} color={color} />}
    </div>
  );
}

/** Tabela no visual novo (08/12/2026): sem caixa pesada e, com `bars`, uma barra proporcional embaixo de cada nome. */
function Table({
  title, heads, rows, empty = "Sem dados no período.", bars, color = DASH_COLORS.blue,
}: { title: string; heads: string[]; rows: ReactNode[][]; empty?: string; bars?: number[]; color?: string }) {
  const max = bars ? Math.max(0, ...bars) : 0;
  return (
    <div data-report-table={title} className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
    <div>
      <h3 className="font-display text-[15px] font-bold">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <table className="rtable mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
              {heads.map((h, i) => (
                <th key={h} className={`py-2 pr-3 ${i ? "text-right" : ""}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, k) => (
              <tr key={k} className="border-t border-line-2">
                {r.map((c, i) => (
                  <td key={i} data-label={heads[i]} {...(i === 0 ? { "data-main": "" } : {})} className={`py-2 pr-3 ${i ? "text-right" : "font-medium"}`}>
                    {c}
                    {i === 0 && bars && max > 0 && (
                      <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-bg print:hidden" aria-hidden>
                        <span className="block h-full rounded-full" style={{ width: `${((bars[k] ?? 0) / max) * 100}%`, background: color }} />
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
    </div>
  );
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ periodo?: string; de?: string; ate?: string }> }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");
  const canOrders = can(staff, "orders", "read");
  const canSolar = can(staff, "solar", "read");
  const canCost = can(staff, "costs", "read");
  if (!canOrders && !canSolar) redirect("/admin");

  // a tela segue a área do painel: Solar, Mobilidade ou as duas (Geral)
  const area = (await getAdminAreaCookie()) ?? "geral";
  const showMob = canOrders && area !== "solar";
  const showSolar = canSolar && area !== "mobilidade";
  // permissão "Exportar" do cargo (0083): imprimir/PDF e planilha só para quem pode tirar os dados de todas as partes na tela
  const canExport = (!showMob || can(staff, "orders", "export")) && (!showSolar || can(staff, "solar", "export"));

  const r = reportRange(await searchParams);
  const scope = await getStoreScope(staff.user_id);
  const ids = storeFilterIds(scope);
  const storeName = new Map(scope.stores.map((s) => [s.id, shortStoreName(s.name)]));
  const storeLabel = scope.multi ? scope.current?.name ?? "Todas as lojas" : scope.current?.name ?? "";
  const supabase = await createClient();
  const db = createServiceClient();
  const fromIso = r.from.toISOString();
  const toIso = r.to.toISOString();

  // ---------------- Mobilidade ----------------
  let orders: Order[] = [];
  if (showMob) {
    // um pedido é pago até poucos dias depois de criado: busca pelos criados desde 90 dias antes e filtra pela data do pagamento
    let q = supabase
      .from("orders")
      .select(
        "id, store_id, status, subtotal_cents, discount_cents, pix_discount_cents, delivery_fee_cents, total_cents, payment_method, channel, paid_at, created_at, coupon_id, seller_id, coupon:coupons(code), items:order_items(variant_id, quantity, unit_price_cents, product_name, variant:product_variants(product:products(category:categories(name))))"
      )
      .gte("created_at", new Date(r.from.getTime() - 90 * 86400000).toISOString())
      .lte("created_at", toIso)
      .limit(5000);
    if (ids) q = q.in("store_id", ids);
    const { data } = await q;
    orders = ((data ?? []) as unknown as Order[]).filter((o) => {
      const w = new Date(o.paid_at ?? o.created_at ?? 0);
      return PAID.includes(o.status) && w >= r.from && w <= r.to;
    });
  }

  // custo das mercadorias vendidas: saídas de venda de cada pedido com o custo médio do momento
  const costByItem = new Map<string, number>();
  const unitsWithCost = new Map<string, number>();
  if (showMob && canCost && orders.length) {
    const oids = orders.map((o) => o.id);
    for (let i = 0; i < oids.length; i += 150) {
      const { data } = await db
        .from("inventory_movements")
        .select("order_id, variant_id, quantity, unit_cost_cents")
        .in("order_id", oids.slice(i, i + 150))
        .lt("quantity", 0);
      for (const m of data ?? []) {
        if (m.unit_cost_cents == null || !m.order_id) continue;
        const k = `${m.order_id}|${m.variant_id}`;
        costByItem.set(k, (costByItem.get(k) ?? 0) - m.quantity * m.unit_cost_cents);
        unitsWithCost.set(k, (unitsWithCost.get(k) ?? 0) - m.quantity);
      }
    }
  }

  const revenue = sum(orders, (o) => o.total_cents);
  const freight = sum(orders, (o) => o.delivery_fee_cents);
  const discounts = sum(orders, (o) => o.discount_cents + o.pix_discount_cents);
  const ticket = orders.length ? Math.round(revenue / orders.length) : 0;
  const cmv = [...costByItem.values()].reduce((n, v) => n + v, 0);

  let unitsSold = 0;
  let unitsNoCost = 0;
  let costedRevenue = 0; // receita só das unidades que têm custo (base do lucro e da margem)
  const seen = new Set<string>();
  const byProduct = new Map<string, { units: number; revenue: number; cost: number; costed: number }>();
  const byCat = new Map<string, { n: number; v: number }>();
  const byStore = new Map<string, { n: number; v: number }>();
  const byPay = new Map<string, { n: number; v: number }>();
  for (const o of orders) {
    add(byStore, o.store_id, o.total_cents);
    add(byPay, o.channel === "manual" ? "Venda manual" : o.payment_method ? PAYMENT_LABEL[o.payment_method] : "Outro", o.total_cents);
    for (const it of o.items) {
      const v = it.unit_price_cents * it.quantity;
      const k = `${o.id}|${it.variant_id}`;
      const first = !seen.has(k);
      seen.add(k);
      const cu = first ? Math.min(unitsWithCost.get(k) ?? 0, it.quantity) : 0;
      unitsSold += it.quantity;
      if (canCost) unitsNoCost += it.quantity - cu;
      costedRevenue += it.unit_price_cents * cu;
      const p = byProduct.get(it.product_name) ?? { units: 0, revenue: 0, cost: 0, costed: 0 };
      byProduct.set(it.product_name, {
        units: p.units + it.quantity,
        revenue: p.revenue + v,
        cost: p.cost + (first ? costByItem.get(k) ?? 0 : 0),
        costed: p.costed + cu,
      });
      const cat = it.variant?.product?.category?.name ?? "Sem categoria";
      const c = byCat.get(cat) ?? { n: 0, v: 0 };
      byCat.set(cat, { n: c.n + it.quantity, v: c.v + v });
    }
  }
  const topProducts = [...byProduct.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 10);
  // lucro e margem só sobre o que tem custo: sem custo, o lucro pareceria a venda inteira (margem de 100%)
  const grossProfit = costedRevenue - cmv;
  const margin = costedRevenue ? grossProfit / costedRevenue : 0;

  // ---------------- Energia solar ----------------
  let received: Quote[] = [];
  let closed: Quote[] = [];
  let pipeline: Quote[] = [];
  const names = new Map<string, string>();
  if (showSolar) {
    const cols = "id, created_at, status, customer_type, store_id, handled_by, source, proposal_cents, closed_cents, closed_at, system_kwp, lost_reason, first_response_at";
    let a = supabase.from("solar_quotes").select(cols).gte("created_at", fromIso).lte("created_at", toIso).limit(5000);
    let b = supabase.from("solar_quotes").select(cols).eq("status", "won").gte("closed_at", fromIso).lte("closed_at", toIso).limit(5000);
    let c = supabase.from("solar_quotes").select(cols).eq("status", "sent").limit(5000);
    if (ids) {
      a = a.in("store_id", ids);
      b = b.in("store_id", ids);
      c = c.in("store_id", ids);
    }
    const [ra, rb, rc, rs] = await Promise.all([a, b, c, db.from("staff_users").select("user_id, display_name")]);
    received = (ra.data ?? []) as unknown as Quote[];
    closed = (rb.data ?? []) as unknown as Quote[];
    pipeline = (rc.data ?? []) as unknown as Quote[];
    for (const s of rs.data ?? []) names.set(s.user_id, s.display_name ?? "Equipe");
  }
  const sold = sum(closed, (q) => q.closed_cents ?? 0);
  const kwp = sum(closed, (q) => Number(q.system_kwp ?? 0));
  const noValue = closed.filter((q) => q.closed_cents == null).length;
  const solarTicket = closed.length - noValue > 0 ? Math.round(sold / (closed.length - noValue)) : 0;
  const perKwp = kwp > 0 ? Math.round(sum(closed.filter((q) => q.system_kwp && q.closed_cents != null), (q) => q.closed_cents ?? 0) / sum(closed.filter((q) => q.system_kwp && q.closed_cents != null), (q) => Number(q.system_kwp))) : 0;
  const wonOfReceived = received.filter((q) => q.status === "won").length;
  const conversion = received.length ? wonOfReceived / received.length : 0;
  const pipelineTotal = sum(pipeline, (q) => q.proposal_cents ?? 0);

  const solarByStore = new Map<string, { n: number; v: number }>();
  const bySeller = new Map<string, { n: number; v: number }>();
  for (const q of closed) {
    add(solarByStore, q.store_id, q.closed_cents ?? 0);
    add(bySeller, q.handled_by ?? "", q.closed_cents ?? 0);
  }
  const byType = new Map<string, { rec: number; won: number }>();
  for (const q of received) {
    const t = byType.get(q.customer_type) ?? { rec: 0, won: 0 };
    byType.set(q.customer_type, { rec: t.rec + 1, won: t.won + (q.status === "won" ? 1 : 0) });
  }
  const reasons = new Map<string, number>();
  for (const q of received.filter((x) => x.status === "lost")) {
    const k = q.lost_reason?.trim() || "Sem motivo informado";
    reasons.set(k, (reasons.get(k) ?? 0) + 1);
  }
  const typeLabel = (id: string) => {
    const t = SOLAR_CUSTOMER_TYPES.find((x) => x.id === id);
    return t ? `${t.icon} ${t.label}` : id;
  };
  const sortV = <K,>(m: Map<K, { n: number; v: number }>) => [...m.entries()].sort((a, b) => b[1].v - a[1].v);

  // ---------------- Números de gestão (17/12/2026, 0084) ----------------
  const now = new Date();
  const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);
  const storeParam = (ids ?? null) as unknown as string[]; // null = todas as lojas que a pessoa vê
  const canInventory = can(staff, "inventory", "read");

  // cupons usados nos pedidos pagos do período (desconto do cupom; o do Pix fica fora)
  const byCoupon = new Map<string, { n: number; disc: number; v: number }>();
  for (const o of orders) {
    if (!o.coupon_id) continue;
    const k = o.coupon?.code ?? "Cupom apagado";
    const c = byCoupon.get(k) ?? { n: 0, disc: 0, v: 0 };
    byCoupon.set(k, { n: c.n + 1, disc: c.disc + o.discount_cents, v: c.v + o.total_cents });
  }

  // estoque de Mobilidade: valor, parado há mais de 60 dias e movimentações do período
  const STALE_DAYS = 60;
  let stockRows: StockAgeRow[] = [];
  let moves: { reason: string; moves: number; units_in: number; units_out: number; cost_in_cents: number }[] = [];
  const variantName = new Map<string, string>();
  if (showMob && canInventory) {
    const [sa, ms2] = await Promise.all([
      db.rpc("stock_age", { p_stores: storeParam, p_area: "mobilidade" }),
      db.rpc("movement_summary", { p_stores: storeParam, p_from: fromIso, p_to: toIso, p_area: "mobilidade" }),
    ]);
    stockRows = (sa.data ?? []) as StockAgeRow[];
    moves = (ms2.data ?? []) as typeof moves;
  }
  const stale = staleStock(stockRows, now, STALE_DAYS);
  const staleShown = stale.slice(0, 20);
  const staleIds = [...new Set(staleShown.map((r) => r.variant_id))];
  if (staleIds.length) {
    const { data } = await db.from("product_variants").select("id, name, product:products(name)").in("id", staleIds);
    for (const v of (data ?? []) as unknown as { id: string; name: string; product: { name: string } | null }[])
      variantName.set(v.id, `${v.product?.name ?? "Produto"}${v.name && v.name !== "Padrão" ? ` (${v.name})` : ""}`);
  }
  const costOf = (r: StockAgeRow) => (r.avg_cost_cents ?? 0) * r.available;
  const stockValue = sum(stockRows, costOf);
  const stockNoCost = stockRows.filter((r) => r.avg_cost_cents == null).length;
  const staleValue = sum(stale, costOf);

  // energia solar: tempo até o primeiro atendimento (pedidos do site) e instalações do período
  const siteReceived = received.filter((q) => q.source === "site");
  const firstResp = median(siteReceived.filter((q) => q.first_response_at).map((q) => ms(q.first_response_at) - ms(q.created_at)));
  let waitingNew: { created_at: string }[] = [];
  type Install = { status: string; ends_at: string; completed_at: string | null; quote: { closed_at: string | null } | null };
  let installs: Install[] = [];
  if (showSolar) {
    let w = supabase.from("solar_quotes").select("created_at").eq("status", "new").order("created_at").limit(500);
    let ap = db
      .from("appointments")
      .select("status, ends_at, completed_at, quote:solar_quotes(closed_at)")
      .eq("kind", "instalacao")
      .gte("starts_at", fromIso)
      .lte("starts_at", toIso)
      .limit(2000);
    if (ids) {
      w = w.in("store_id", ids);
      ap = ap.in("store_id", ids);
    }
    const [rw, ra2] = await Promise.all([w, ap]);
    waitingNew = (rw.data ?? []) as { created_at: string }[];
    installs = (ra2.data ?? []) as unknown as Install[];
  }
  const instDone = installs.filter((i) => i.status === "concluido");
  const instOpen = installs.filter((i) => i.status === "agendado" || i.status === "em_andamento");
  const instLate = instOpen.filter((i) => ms(i.ends_at) < now.getTime());
  const closeToInstall = median(instDone.filter((i) => i.completed_at && i.quote?.closed_at).map((i) => ms(i.completed_at) - ms(i.quote!.closed_at)));

  // geral: suporte e vendas por pessoa da equipe
  const showGeneral = area === "geral";
  const canSupport = showGeneral && can(staff, "support", "read");
  type Ticket = { type: string; status: string; created_at: string; resolved_at: string | null };
  let ticketsOpened: Ticket[] = [];
  let ticketsResolved: Ticket[] = [];
  let ticketsOpenNow = 0;
  if (canSupport) {
    let a2 = supabase.from("support_tickets").select("type, status, created_at, resolved_at").gte("created_at", fromIso).lte("created_at", toIso).limit(5000);
    let b2 = supabase.from("support_tickets").select("type, status, created_at, resolved_at").gte("resolved_at", fromIso).lte("resolved_at", toIso).limit(5000);
    let c2 = supabase.from("support_tickets").select("*", { count: "exact", head: true }).neq("status", "resolved");
    if (ids) {
      a2 = a2.in("store_id", ids);
      b2 = b2.in("store_id", ids);
      c2 = c2.in("store_id", ids);
    }
    const [x, y, z] = await Promise.all([a2, b2, c2]);
    ticketsOpened = (x.data ?? []) as Ticket[];
    ticketsResolved = (y.data ?? []) as Ticket[];
    ticketsOpenNow = z.count ?? 0;
  }
  const resolveTime = (t: Ticket) => ms(t.resolved_at) - ms(t.created_at);
  const ticketTypes = [...new Set([...ticketsOpened, ...ticketsResolved].map((t) => t.type))];
  // vendas por pessoa: só para quem vê a equipe toda (sigilo de vendas, 0066)
  const showTeam = showGeneral && showMob && showSolar && can(staff, "staff", "team");
  const byPerson = new Map<string, { mn: number; mv: number; sn: number; sv: number }>();
  if (showTeam) {
    for (const o of orders) {
      const k = o.seller_id ?? "";
      const c = byPerson.get(k) ?? { mn: 0, mv: 0, sn: 0, sv: 0 };
      byPerson.set(k, { ...c, mn: c.mn + 1, mv: c.mv + o.total_cents });
    }
    for (const q of closed) {
      const k = q.handled_by ?? "";
      const c = byPerson.get(k) ?? { mn: 0, mv: 0, sn: 0, sv: 0 };
      byPerson.set(k, { ...c, sn: c.sn + 1, sv: c.sv + (q.closed_cents ?? 0) });
    }
  }

  // receita dia a dia no período (visual novo, 08/12/2026): Mobilidade pelo pagamento, Solar pelo fechamento
  const dayOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) : "");
  const dayKeys: string[] = [];
  for (let t = new Date(`${r.de}T12:00:00-03:00`).getTime(), end = new Date(`${r.ate}T12:00:00-03:00`).getTime(); t <= end && dayKeys.length < 400; t += 86400000)
    dayKeys.push(dayOf(new Date(t).toISOString()));
  const mobDaily = dayKeys.map((d) => sum(orders.filter((o) => dayOf(o.paid_at ?? o.created_at) === d), (o) => o.total_cents));
  const solDaily = dayKeys.map((d) => sum(closed.filter((q) => dayOf(q.closed_at) === d), (q) => q.closed_cents ?? 0));
  const chartSeries = [
    ...(showMob ? [{ name: "Mobilidade", color: DASH_COLORS.blue, points: mobDaily }] : []),
    ...(showSolar ? [{ name: "Energia solar", color: DASH_COLORS.orange, points: solDaily }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Relatórios"
        desc={`${fmtDay(r.de)} a ${fmtDay(r.ate)}${storeLabel ? ` · 🏬 ${storeLabel}` : ""}${area === "geral" ? " · Geral" : area === "solar" ? " · Energia solar" : " · Mobilidade"}`}
        actions={canExport ? <ReportTools title={`Relatorio Intell ${r.de} a ${r.ate}`} /> : undefined}
      />

      <div className="mb-6 flex flex-wrap items-end gap-2 print:hidden">
        {REPORT_PRESETS.map((p) => (
          <Link key={p.id} href={`/admin/relatorios?periodo=${p.id}`} className={btn(r.preset === p.id ? "dark" : "ghost", "sm")}>
            {p.label}
          </Link>
        ))}
        <form className="flex flex-wrap items-end gap-2">
          <input type="date" name="de" defaultValue={r.de} aria-label="De" className={`${inputCls} w-auto`} />
          <input type="date" name="ate" defaultValue={r.ate} aria-label="Até" className={`${inputCls} w-auto`} />
          <button className={btn(r.preset === "custom" ? "dark" : "default", "sm")}>Aplicar</button>
        </form>
      </div>

      {/* só o que está aqui dentro vai para a impressão e para a planilha (07/12/2026) */}
      <div id="relatorio">
      <p className="mb-3 hidden text-sm print:block">
        <b>Intell · Relatórios</b> · {fmtDay(r.de)} a {fmtDay(r.ate)}{storeLabel ? ` · ${storeLabel}` : ""}
      </p>
      {dayKeys.length > 1 && chartSeries.length > 0 && (
        <DashCard title="Receita no período" right={<Legend items={chartSeries} />} className="mb-4">
          <AreaChart series={chartSeries} labels={dayKeys.map((d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`)} format={brl} />
        </DashCard>
      )}
      {showMob && showSolar && (
        <div className="mb-2 grid gap-3 sm:grid-cols-3">
          <Kpi label="Faturamento total" value={brl(revenue + sold)} sub="Mobilidade pago + Solar fechado" spark={mobDaily.map((v, i) => v + solDaily[i])} />
          <Kpi label="Mobilidade" value={brl(revenue)} sub={`${orders.length} pedido(s)`} spark={mobDaily} />
          <Kpi label="Energia solar" value={brl(sold)} sub={`${closed.length} venda(s)`} spark={solDaily} color={DASH_COLORS.orange} />
        </div>
      )}

      {showMob && (
        <>
          <h2 className="mb-3 mt-6 font-display text-lg font-bold">🛵 Mobilidade elétrica</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Faturamento" value={brl(revenue)} sub={`${orders.length} pedido(s) pago(s)`} spark={mobDaily} />
            <Kpi label="Ticket médio" value={brl(ticket)} sub={`${unitsSold} unidade(s) vendida(s)`} />
            <Kpi label="Frete cobrado" value={brl(freight)} />
            <Kpi label="Descontos" value={brl(discounts)} sub="Cupons e Pix" />
            {canCost && (
              <>
                <Kpi label="Custo das mercadorias" value={brl(cmv)} />
                <Kpi label="Lucro bruto" value={costedRevenue ? brl(grossProfit) : "—"} tone={!costedRevenue ? "" : grossProfit < 0 ? "text-red" : "text-green"} sub={costedRevenue ? "Vendas com custo: preço − custo (sem frete)" : "Informe o custo no Estoque"} />
                <Kpi label="Margem bruta" value={costedRevenue ? pct(margin) : "—"} tone={!costedRevenue ? "" : margin < 0.1 ? "text-red" : margin < 0.25 ? "text-amber" : "text-green"} />
                <Kpi
                  label="Vendidas sem custo"
                  value={unitsNoCost}
                  tone={unitsNoCost ? "text-amber" : ""}
                  sub={unitsNoCost ? "Lucro acima do real: informe o custo no Estoque" : "Todas com custo"}
                />
              </>
            )}
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Table
              title="Produtos mais vendidos"
              bars={topProducts.map(([, p]) => p.revenue)}
              heads={canCost ? ["Produto", "Unid.", "Receita", "Lucro"] : ["Produto", "Unid.", "Receita"]}
              rows={topProducts.map(([name, p]) => [
                name,
                p.units,
                brl(p.revenue),
                ...(canCost ? [p.costed === p.units ? brl(p.revenue - p.cost) : <span key="x" className="text-muted">sem custo</span>] : []),
              ])}
            />
            <Table title="Por categoria" bars={[...byCat.values()].map((c) => c.v).sort((a, b) => b - a)} heads={["Categoria", "Unid.", "Receita"]} rows={[...byCat.entries()].sort((a, b) => b[1].v - a[1].v).map(([k, c]) => [k, c.n, brl(c.v)])} />
            {scope.stores.length > 1 && (
              <Table title="Por loja" bars={sortV(byStore).map(([, c]) => c.v)} heads={["Loja", "Pedidos", "Faturamento"]} rows={sortV(byStore).map(([k, c]) => [storeName.get(k) ?? "Loja", c.n, brl(c.v)])} />
            )}
            <Table title="Por forma de pagamento" bars={sortV(byPay).map(([, c]) => c.v)} heads={["Forma", "Pedidos", "Valor"]} rows={sortV(byPay).map(([k, c]) => [k, c.n, brl(c.v)])} />
            <Table
              title="Cupons usados"
              heads={["Cupom", "Pedidos", "Desconto", "Faturamento"]}
              bars={[...byCoupon.values()].map((c) => c.v).sort((a, b) => b - a)}
              rows={[...byCoupon.entries()].sort((a, b) => b[1].v - a[1].v).map(([k, c]) => [k, c.n, brl(c.disc), brl(c.v)])}
              empty="Nenhum pedido pago com cupom no período."
            />
          </div>

          {canInventory && (
            <>
              <h3 className="mb-3 mt-6 font-display text-base font-bold">📦 Estoque de Mobilidade</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {canCost && (
                  <Kpi
                    label="Valor do estoque (custo)"
                    value={brl(stockValue)}
                    sub={stockNoCost ? `${stockNoCost} item(ns) sem custo ficam fora` : "Disponível hoje, pelo custo médio"}
                    tone={stockNoCost ? "text-amber" : ""}
                  />
                )}
                <Kpi
                  label={`Parado há mais de ${STALE_DAYS} dias`}
                  value={stale.length}
                  sub={canCost ? `${brl(staleValue)} em custo · ${stale.filter((x) => x.neverSold).length} nunca vendeu` : `${stale.filter((x) => x.neverSold).length} nunca vendeu`}
                  tone={stale.length ? "text-amber" : ""}
                />
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <Table
                  title={`Estoque parado (sem venda há mais de ${STALE_DAYS} dias)`}
                  heads={[
                    "Produto",
                    ...(scope.stores.length > 1 ? ["Loja"] : []),
                    "Disponível",
                    "Sem vender há",
                    ...(canCost ? ["Custo parado"] : []),
                  ]}
                  rows={staleShown.map((x) => [
                    variantName.get(x.variant_id) ?? "Produto",
                    ...(scope.stores.length > 1 ? [storeName.get(x.store_id) ?? "Loja"] : []),
                    x.available,
                    `${x.idleDays} dias${x.neverSold ? " (nunca vendeu)" : ""}`,
                    ...(canCost ? [x.avg_cost_cents == null ? "sem custo" : brl(costOf(x))] : []),
                  ])}
                  empty="Nada parado: tudo que está em estoque vendeu nos últimos 60 dias ou chegou há pouco."
                />
                <Table
                  title="Movimentações de estoque no período"
                  heads={canCost ? ["Tipo", "Lançamentos", "Entraram", "Saíram", "Custo das entradas"] : ["Tipo", "Lançamentos", "Entraram", "Saíram"]}
                  rows={moves
                    .sort((a, b) => b.moves - a.moves)
                    .map((m) => [
                      MOVEMENT_LABEL[m.reason]?.label.replace(/^./, (c) => c.toUpperCase()) ?? m.reason,
                      m.moves,
                      m.units_in || "—",
                      m.units_out || "—",
                      ...(canCost ? [m.cost_in_cents ? brl(m.cost_in_cents) : "—"] : []),
                    ])}
                  empty="Nenhuma movimentação no período."
                />
              </div>
              {stale.length > staleShown.length && (
                <p className="mt-2 text-xs text-muted">Mostrando os {staleShown.length} mais parados de {stale.length}.</p>
              )}
            </>
          )}
        </>
      )}

      {showSolar && (
        <>
          <h2 className="mb-3 mt-8 font-display text-lg font-bold">☀️ Energia solar</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Vendido no período" value={brl(sold)} sub={`${closed.length} venda(s) fechada(s)`} spark={solDaily} color={DASH_COLORS.orange} />
            <Kpi label="Potência vendida" value={kwpTxt(kwp)} sub={perKwp ? `${brl(perKwp)} por kWp` : "Informe o kWp nos pedidos"} />
            <Kpi label="Ticket médio" value={brl(solarTicket)} />
            <Kpi label="Conversão" value={pct(conversion)} sub={`${wonOfReceived} de ${received.length} pedido(s) recebido(s)`} />
            <Kpi label="Pedidos recebidos" value={received.length} sub={`${received.filter((q) => q.source === "site").length} pelo site · ${received.filter((q) => q.source === "painel").length} pela equipe`} />
            <Kpi label="Em negociação" value={brl(pipelineTotal)} sub={`${pipeline.length} proposta(s) enviada(s)`} />
            <Kpi label="Não fecharam" value={received.filter((q) => q.status === "lost").length} sub="Dos recebidos no período" />
            {noValue > 0 && <Kpi label="Fechados sem valor" value={noValue} tone="text-amber" sub="Preencha em Valores da venda" />}
            <Kpi
              label="1º atendimento (mediana)"
              value={durationLabel(firstResp)}
              sub={`Pedidos do site · ${waitingNew.length} esperando agora${waitingNew[0] ? ` (o mais antigo há ${durationLabel(now.getTime() - ms(waitingNew[0].created_at))})` : ""}`}
              tone={waitingNew.length ? "text-amber" : ""}
            />
            <Kpi label="Instalações concluídas" value={instDone.length} sub={`${instOpen.length} a fazer no período`} />
            <Kpi label="Instalações atrasadas" value={instLate.length} tone={instLate.length ? "text-red" : ""} sub="Passaram do horário sem concluir" />
            <Kpi label="Do fechamento à instalação" value={durationLabel(closeToInstall)} sub="Mediana das concluídas" />
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Table title="Vendas por vendedor" bars={sortV(bySeller).map(([, c]) => c.v)} color={DASH_COLORS.orange} heads={["Vendedor", "Vendas", "Valor"]} rows={sortV(bySeller).map(([k, c]) => [k ? names.get(k) ?? "Equipe" : "Sem responsável", c.n, brl(c.v)])} />
            {scope.stores.length > 1 && (
              <Table title="Vendas por loja" bars={sortV(solarByStore).map(([, c]) => c.v)} color={DASH_COLORS.orange} heads={["Loja", "Vendas", "Valor"]} rows={sortV(solarByStore).map(([k, c]) => [storeName.get(k) ?? "Loja", c.n, brl(c.v)])} />
            )}
            <Table
              title="Por tipo de imóvel"
              heads={["Imóvel", "Recebidos", "Fecharam", "Conversão"]}
              rows={[...byType.entries()].sort((a, b) => b[1].rec - a[1].rec).map(([k, t]) => [typeLabel(k), t.rec, t.won, pct(t.rec ? t.won / t.rec : 0)])}
            />
            <Table title="Motivos de não fechar" heads={["Motivo", "Pedidos"]} rows={[...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n])} empty="Nenhum pedido perdido no período." />
          </div>
        </>
      )}

      {(canSupport || showTeam) && (
        <>
          <h2 className="mb-3 mt-8 font-display text-lg font-bold">⚙️ Atendimento e equipe</h2>
          {canSupport && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi label="Chamados abertos" value={ticketsOpened.length} sub="No período" />
              <Kpi label="Chamados resolvidos" value={ticketsResolved.length} sub="No período" />
              <Kpi label="Tempo para resolver" value={durationLabel(median(ticketsResolved.map(resolveTime)))} sub="Mediana dos resolvidos" />
              <Kpi label="Em aberto agora" value={ticketsOpenNow} tone={ticketsOpenNow ? "text-amber" : ""} />
            </div>
          )}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {canSupport && (
              <Table
                title="Suporte por tipo"
                heads={["Tipo", "Abertos", "Resolvidos", "Tempo para resolver"]}
                rows={ticketTypes.map((t) => {
                  const res = ticketsResolved.filter((x) => x.type === t);
                  const info = TICKET_TYPE[t as keyof typeof TICKET_TYPE];
                  return [info ? `${info.icon} ${info.label}` : t, ticketsOpened.filter((x) => x.type === t).length, res.length, durationLabel(median(res.map(resolveTime)))];
                })}
                empty="Nenhum chamado no período."
              />
            )}
            {showTeam && (
              <Table
                title="Vendas por pessoa da equipe"
                heads={["Pessoa", "Mobilidade", "Solar", "Total"]}
                bars={[...byPerson.values()].map((c) => c.mv + c.sv).sort((a, b) => b - a)}
                rows={[...byPerson.entries()]
                  .sort((a, b) => b[1].mv + b[1].sv - (a[1].mv + a[1].sv))
                  .map(([k, c]) => [
                    k ? names.get(k) ?? "Equipe" : "Sem vendedor (site)",
                    c.mn ? `${c.mn} · ${brl(c.mv)}` : "—",
                    c.sn ? `${c.sn} · ${brl(c.sv)}` : "—",
                    brl(c.mv + c.sv),
                  ])}
              />
            )}
          </div>
        </>
      )}
      </div>
    </>
  );
}
