import type { ReactNode } from "react";
import Link from "next/link";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { Card } from "@/components/admin/ui";
import { Donut, RevenueChart } from "@/components/admin/dashboard-charts";
import { PushNudge } from "@/components/admin/push-settings";
import { getStoreScope, stockForScope, storeFilterIds } from "@/lib/admin-store";
import { getAdminAreaCookie } from "@/lib/admin-area-server";
import { GeralHome, SolarHome } from "./area-homes";
import { GoalCard } from "@/components/admin/goal-card";
import { monthInfo } from "@/lib/goals";

export const metadata = { title: "Painel" };

const PAID = ["paid", "preparing", "ready_for_pickup", "out_for_delivery", "delivered"];
const PERIODS = [
  { id: "hoje", label: "Hoje", days: 1 },
  { id: "7", label: "7 dias", days: 7 },
  { id: "30", label: "30 dias", days: 30 },
  { id: "ano", label: "12 meses", days: 365 },
] as const;
const TZ = "America/Sao_Paulo";

type Order = {
  id: string;
  status: string;
  total_cents: number;
  payment_method: PaymentMethod | null;
  channel: string;
  created_at: string;
  paid_at: string | null;
  items: {
    quantity: number;
    unit_price_cents: number;
    product_name: string;
    variant: { product: { category: { name: string } | null } | null } | null;
  }[];
};

const pct = (cur: number, prev: number) => (prev ? Math.round(((cur - prev) / prev) * 100) : cur ? 100 : 0);
const dayKey = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ }); // 2026-10-22
const hourKey = (d: Date) => Number(d.toLocaleString("en-US", { timeZone: TZ, hour: "2-digit", hour12: false })) % 24;
const monthKey = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ }).slice(0, 7);

export default async function AdminDashboard({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const staff = await getStaff();
  // painel por área (ROADMAP A4): Solar e Geral têm tela inicial própria; esta continua sendo a de Mobilidade
  const area = (await getAdminAreaCookie()) ?? (staff && !can(staff, "orders", "read") ? (can(staff, "solar", "read") ? "solar" : "geral") : null);
  if (staff && area === "solar") return <SolarHome staff={staff} />;
  if (staff && area === "geral") return <GeralHome staff={staff} />;
  const { periodo = "30" } = await searchParams;
  const period = PERIODS.find((p) => p.id === periodo) ?? PERIODS[2];
  const now = new Date();
  const start =
    period.id === "hoje"
      ? new Date(`${dayKey(now)}T00:00:00-03:00`)
      : new Date(now.getTime() - period.days * 86400000);
  const prevStart = new Date(start.getTime() - (now.getTime() - start.getTime()));

  const supabase = await createClient();
  const db = createServiceClient();

  // multiloja (3d-3): todos os números seguem a loja escolhida no seletor. O filtro vale SEMPRE (não só o RLS):
  // quem é da equipe e também compra lê as próprias compras de qualquer loja, e elas não entram no resumo.
  const scope = staff ? await getStoreScope(staff.user_id) : null;
  const ids = scope ? storeFilterIds(scope) : [];
  // com seletor, ou para quem trabalha numa loja só (sem seletor, mas a loja precisa estar clara)
  const storeLabel = scope && (scope.multi || !scope.canAll) ? scope.current?.name ?? "todas as lojas" : null;

  let qOrders = supabase
    .from("orders")
    .select(
      "id, status, total_cents, payment_method, channel, created_at, paid_at, items:order_items(quantity, unit_price_cents, product_name, variant:product_variants(product:products(category:categories(name))))"
    )
    .gte("created_at", prevStart.toISOString())
    .limit(5000);
  let qAwaiting = supabase.from("orders").select("total_cents, payment_method").eq("status", "awaiting_payment");
  let qReleases = supabase.from("sale_release_requests").select("*", { count: "exact", head: true }).eq("status", "pending");
  let qAlerts = db.from("stock_alerts").select("variant_id").is("notified_at", null);
  let qCities = db.from("sale_release_requests").select("city").gte("created_at", start.toISOString());
  let qToSeparate = supabase.from("orders").select("*", { count: "exact", head: true }).eq("status", "paid");
  if (ids) {
    qOrders = qOrders.in("store_id", ids);
    qAwaiting = qAwaiting.in("store_id", ids);
    qReleases = qReleases.in("store_id", ids);
    qAlerts = qAlerts.in("store_id", ids);
    qCities = qCities.in("store_id", ids);
    qToSeparate = qToSeparate.in("store_id", ids);
  }

  const [{ data }, { data: awaitingRows }, { count: pendingReleases }, { data: variantRows }, { data: alerts }, { data: releaseCities }, { count: paidToSeparate }, scoped] =
    await Promise.all([
      qOrders,
      qAwaiting,
      qReleases,
      supabase.from("product_variants").select("id, stock, reserved, min_stock, active, product:products(active)"),
      qAlerts,
      qCities,
      qToSeparate,
      scope ? stockForScope(scope) : Promise.resolve(null),
    ]);
  // estoque mínimo: saldo da loja escolhida (com uma loja só, o número da variação já é o dela)
  const variants = (variantRows ?? []).map((v) => {
    if (!scoped) return v;
    const s = scoped.get(v.id);
    return { ...v, stock: s?.stock ?? 0, reserved: s?.reserved ?? 0 };
  });

  const orders = (data ?? []) as unknown as Order[];
  const when = (o: Order) => new Date(o.paid_at ?? o.created_at);
  const paidIn = (from: Date, to: Date) => orders.filter((o) => PAID.includes(o.status) && when(o) >= from && when(o) < to);
  const cur = paidIn(start, now);
  const prev = paidIn(prevStart, start);
  const revenue = cur.reduce((s, o) => s + o.total_cents, 0);
  const prevRevenue = prev.reduce((s, o) => s + o.total_cents, 0);
  const ticket = cur.length ? Math.round(revenue / cur.length) : 0;
  const created = orders.filter((o) => new Date(o.created_at) >= start);
  const lost = created.filter((o) => o.status === "expired" || o.status === "cancelled").length;

  // série temporal
  const buckets: { key: string | number; label: string; revenue: number; orders: number }[] = [];
  if (period.id === "hoje") {
    for (let h = 0; h < 24; h++) buckets.push({ key: h, label: `${h}h`, revenue: 0, orders: 0 });
  } else if (period.id === "ano") {
    // mês atual em Brasília (o servidor em UTC já está no mês seguinte nas últimas 3 h do mês)
    const [cy, cm] = monthKey(now).split("-").map(Number);
    for (let m = 11; m >= 0; m--) {
      // dia 15: longe da virada do mês, a chave (horário de Brasília) e o rótulo sempre caem no mesmo mês
      // (com o dia 1, o servidor em UTC rotulava "out" um mês que, em Brasília, ainda era setembro)
      const d = new Date(Date.UTC(cy, cm - 1 - m, 15, 12));
      buckets.push({ key: monthKey(d), label: d.toLocaleDateString("pt-BR", { month: "short", timeZone: TZ }).replace(".", ""), revenue: 0, orders: 0 });
    }
  } else {
    for (let i = period.days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      buckets.push({ key: dayKey(d), label: d.toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" }), revenue: 0, orders: 0 });
    }
  }
  const keyOf = (d: Date) => (period.id === "hoje" ? hourKey(d) : period.id === "ano" ? monthKey(d) : dayKey(d));
  cur.forEach((o) => {
    const b = buckets.find((x) => x.key === keyOf(when(o)));
    if (b) {
      b.revenue += o.total_cents;
      b.orders += 1;
    }
  });

  // por categoria, forma de pagamento e top produtos
  const byCat = new Map<string, number>();
  const byProduct = new Map<string, { revenue: number; units: number }>();
  cur.forEach((o) =>
    o.items.forEach((i) => {
      const v = i.unit_price_cents * i.quantity;
      const cat = i.variant?.product?.category?.name ?? "Sem categoria";
      byCat.set(cat, (byCat.get(cat) ?? 0) + v);
      const p = byProduct.get(i.product_name) ?? { revenue: 0, units: 0 };
      byProduct.set(i.product_name, { revenue: p.revenue + v, units: p.units + i.quantity });
    })
  );
  const byPay = new Map<string, number>();
  cur.forEach((o) => {
    const k = o.channel === "manual" ? "Venda manual" : o.payment_method ? PAYMENT_LABEL[o.payment_method] : "Outro";
    byPay.set(k, (byPay.get(k) ?? 0) + 1);
  });
  const top = [...byProduct.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5);
  const topMax = top[0]?.[1].revenue ?? 1;

  // precisa de ação (agora, independente do período)
  const awaiting = awaitingRows ?? [];
  const sellerWaiting = awaiting.filter((o) => o.payment_method === "seller_direct").length;
  const toSeparate = paidToSeparate ?? 0;
  // só o que está à venda (variação e produto ativos): item desativado esgotado não precisa de ação
  const vs = (variants ?? []).filter(
    (v) => v.active !== false && (v as { product?: { active: boolean | null } | null }).product?.active !== false
  );
  const low = vs.filter((v) => v.stock - v.reserved > 0 && v.stock - v.reserved <= (v.min_stock ?? 0)).length;
  const soldOut = vs.filter((v) => v.stock - v.reserved <= 0).length;
  const waitingAlerts = (alerts ?? []).length;
  const cities = new Map<string, number>();
  (releaseCities ?? []).forEach((r) => r.city && cities.set(r.city, (cities.get(r.city) ?? 0) + 1));
  const topCities = [...cities.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

  // cada aviso só aparece para quem pode abrir a tela dele (ex.: vendedor sem Estoque não vê "estoque mínimo")
  const sees = (module: string) => !!staff && can(staff, module, "read");
  const actions = [
    pendingReleases && sees("releases") ? { tone: "bad", icon: "📍", text: <><b>{pendingReleases} liberação(ões)</b> esperando resposta</>, href: "/admin/liberacoes" } : null,
    sellerWaiting && sees("orders") ? { tone: "warn", icon: "⏳", text: <><b>{sellerWaiting} pedido(s)</b> “combinar com o vendedor” para confirmar</>, href: "/admin/pedidos?aba=aguardando" } : null,
    toSeparate && sees("orders") ? { tone: "info", icon: "📦", text: <><b>{toSeparate} pedido(s) pago(s)</b> aguardando separação</>, href: "/admin/pedidos?aba=pagos" } : null,
    soldOut && sees("inventory") ? { tone: "bad", icon: "🚫", text: <><b>{soldOut} item(ns)</b> esgotado(s)</>, href: "/admin/estoque?filtro=esgotado" } : null,
    low && sees("inventory") ? { tone: "warn", icon: "📉", text: <><b>{low} item(ns)</b> no estoque mínimo</>, href: "/admin/estoque?filtro=baixo" } : null,
    waitingAlerts && sees("inventory") ? { tone: "info", icon: "🔔", text: <><b>{waitingAlerts} cliente(s)</b> no avise-me</>, href: "/admin/estoque?filtro=esgotado" } : null,
  ].filter(Boolean) as { tone: string; icon: string; text: ReactNode; href: string }[];
  const toneCls: Record<string, string> = { bad: "bg-red/10 text-[#7a1f23]", warn: "bg-amber/10 text-[#6b4300]", info: "bg-blue-50 text-blue-800" };

  // "Precisa de ação": no celular vai para o topo (é o que o vendedor quer ver ao abrir o app);
  // no computador fica na coluna da direita, embaixo
  const actionsBlock = (
    <>
      <h3 className="font-display text-base font-bold">Precisa de ação</h3>
      <div className="mt-3 space-y-2">
        {actions.length === 0 && <p className="rounded-xl bg-green/10 px-3.5 py-3 text-sm text-[#0f5132]">✔ Tudo em dia.</p>}
        {actions.map((a, i) => (
          <Link key={i} href={a.href} className={`flex min-h-12 items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm transition hover:opacity-80 active:opacity-70 ${toneCls[a.tone]}`}>
            <span>{a.icon}</span>
            <span className="flex-1">{a.text}</span>
            <span aria-hidden className="opacity-50">›</span>
          </Link>
        ))}
      </div>
      {topCities.length > 0 && (
        <>
          <h4 className="mt-5 text-[13px] font-semibold">Cidades que mais pedem liberação</h4>
          <table className="mt-1.5 w-full text-sm">
            <tbody>
              {topCities.map(([c, n]) => (
                <tr key={c}><td className="py-1">{c}</td><td className="py-1 text-right font-semibold">{n}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );

  // metas do mês (0065): vendido no mês (pedidos pagos, horário de Brasília) contra a meta das lojas do seletor
  const month = monthInfo(now);
  let qMonth = supabase
    .from("orders")
    .select("total_cents, status, paid_at, created_at")
    .gte("created_at", new Date(month.start.getTime() - 15 * 86400000).toISOString())
    .limit(5000);
  let qGoals = supabase.from("store_goals").select("mobilidade_cents");
  if (ids) {
    qMonth = qMonth.in("store_id", ids);
    qGoals = qGoals.in("store_id", ids);
  }
  const [{ data: monthRows }, { data: goalRows }] = await Promise.all([qMonth, qGoals]);
  const monthSold = (monthRows ?? [])
    .filter((o) => PAID.includes(o.status) && new Date(o.paid_at ?? o.created_at ?? 0) >= month.start)
    .reduce((n, o) => n + o.total_cents, 0);
  const goalMob = (goalRows ?? []).reduce((n, g) => n + (g.mobilidade_cents ?? 0), 0) || null;

  const delta = pct(revenue, prevRevenue);
  const greeting = (() => {
    const h = hourKey(now);
    return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  })();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">{greeting}, {staff?.display_name ?? "equipe"}</h1>
          <p className="mt-1 text-sm text-muted">
            {now.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" })} ·{" "}
            {storeLabel ? <b className="text-ink">🏬 {storeLabel}</b> : "resumo da loja"}
          </p>
        </div>
        <div className="flex w-full gap-1 rounded-full border border-line bg-white p-1 sm:w-auto">
          {PERIODS.map((p) => (
            <Link
              key={p.id}
              href={`/admin?periodo=${p.id}`}
              className={`flex-1 whitespace-nowrap rounded-full px-2 py-2 text-center text-[13.5px] font-medium sm:flex-none sm:px-4 ${p.id === period.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>

      {/* convite para ativar as notificações (só aparece quando dá para ativar e ainda não foi ativado) */}
      <PushNudge />

      {/* celular: o que precisa de ação vem primeiro */}
      <Card className="mb-4 p-4 lg:hidden">{actionsBlock}</Card>

      {/* números: dois por linha no celular, receita ocupando a linha toda */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {/* card escuro próprio: o Card padrão tem bg-white, que brigava com o fundo escuro */}
        <div className="col-span-2 rounded-2xl bg-ink p-4 text-white shadow-[0_10px_30px_-10px_rgba(15,17,21,.35)] sm:col-span-1 sm:p-5">
          <div className="text-[13px] text-[#9aa0ad]">Receita · {period.label.toLowerCase()}</div>
          <div className="font-display mt-1.5 text-[28px] font-extrabold tracking-tight text-white">{brl(revenue)}</div>
          <div className={`text-[12.5px] font-medium ${delta >= 0 ? "text-[#5ee29a]" : "text-[#ff8d91]"}`}>
            {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}% vs. período anterior
          </div>
        </div>
        <Card className="p-4 sm:p-5">
          <div className="text-[13px] text-muted">Pedidos pagos</div>
          <div className="font-display mt-1.5 text-[24px] font-extrabold tracking-tight sm:text-[28px]">{cur.length}</div>
          <div className="text-[12.5px] text-muted">ticket médio {brl(ticket)}</div>
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="text-[13px] text-muted">Aguardando pagamento</div>
          <div className="font-display mt-1.5 text-[24px] font-extrabold tracking-tight sm:text-[28px]">{awaiting.length}</div>
          <div className="text-[12.5px] text-muted">{brl(awaiting.reduce((s, o) => s + o.total_cents, 0))} em reserva</div>
        </Card>
        <Card className="col-span-2 p-4 sm:col-span-1 sm:p-5">
          <div className="text-[13px] text-muted">Não concluídos no período</div>
          <div className="font-display mt-1.5 text-[24px] font-extrabold tracking-tight sm:text-[28px]">{lost}</div>
          <div className="text-[12.5px] text-muted">expirados ou cancelados de {created.length} criados</div>
        </Card>
      </div>

      <div className="mt-4">
        <GoalCard title={`Meta de ${month.label} · Mobilidade`} sold={monthSold} goal={goalMob} canEdit={!!staff && can(staff, "stores", "write")} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[2fr_1fr]">
        <Card className="p-4 sm:p-6">
          <h3 className="font-display text-base font-bold">Receita e pedidos</h3>
          <p className="mb-3 text-[13px] text-muted">Pedidos pagos · {period.label.toLowerCase()}</p>
          <RevenueChart data={buckets.map(({ label, revenue, orders }) => ({ label, revenue, orders }))} />
        </Card>
        <Card className="p-4 sm:p-6">
          <h3 className="font-display text-base font-bold">Receita por categoria</h3>
          <p className="mb-1 text-[13px] text-muted">{period.label}</p>
          <Donut money data={[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }))} />
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="p-4 sm:p-6">
          <h3 className="font-display text-base font-bold">Top produtos</h3>
          <p className="mb-3 text-[13px] text-muted">Receita · {period.label.toLowerCase()}</p>
          {top.length === 0 && <p className="text-sm text-muted">Sem vendas no período.</p>}
          {top.map(([name, v], i) => (
            <div key={name} className="flex items-center gap-3 border-b border-line-2 py-2.5 last:border-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-bg text-xs font-bold">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-[13px]">
                  <b className="truncate">{name}</b>
                  <span className="shrink-0 text-muted">{brl(v.revenue)} · {v.units} un.</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line-2">
                  <i className="block h-full rounded-full bg-brand" style={{ width: `${(v.revenue / topMax) * 100}%` }} />
                </div>
              </div>
            </div>
          ))}
        </Card>
        <Card className="p-4 sm:p-6">
          <h3 className="font-display text-base font-bold">Formas de pagamento</h3>
          <p className="mb-1 text-[13px] text-muted">Nº de pedidos pagos</p>
          <Donut data={[...byPay.entries()].map(([name, value]) => ({ name, value }))} />
        </Card>
        {/* computador: "Precisa de ação" na coluna da direita (no celular ele já apareceu no topo) */}
        <Card className="hidden p-6 lg:block">{actionsBlock}</Card>
      </div>
      <p className="mt-4 text-xs text-muted">
        💡 Visitas, conversão do site e origem dos clientes (Instagram, Google…) precisam de uma ferramenta de analytics, como PostHog ou Google
        Analytics. Dá para ligar depois.
      </p>
    </>
  );
}
