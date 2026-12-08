import Link from "next/link";
import type { ReactNode } from "react";
import { can, type getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TZ, brl, fmtDayTime } from "@/lib/format";
import { GoalCard } from "@/components/admin/goal-card";
import { monthInfo } from "@/lib/goals";

const PAID = ["paid", "preparing", "ready_for_pickup", "out_for_delivery", "delivered"];
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";
import { Card, btn } from "@/components/admin/ui";
import { PushNudge } from "@/components/admin/push-settings";
import { AreaChart, DASH_COLORS, DashCard, KpiCard, Legend, ProgressRow, deltaBadge } from "@/components/admin/dash";
import { shiftMonth } from "@/lib/commission";

/*
 * Telas iniciais do painel por área (ROADMAP A4): Solar e Geral. A de Mobilidade continua em page.tsx.
 * Os números seguem a loja escolhida no seletor e o que o cargo pode ver (RLS).
 */

type Staff = NonNullable<Awaited<ReturnType<typeof getStaff>>>;
type Action = { tone: "bad" | "warn" | "info"; icon: string; text: ReactNode; href: string };

const TONE: Record<Action["tone"], string> = {
  bad: "bg-red/10 text-[#7a1f23]",
  warn: "bg-amber/10 text-[#6b4300]",
  info: "bg-blue-50 text-blue-800",
};

const KIND: Record<string, string> = {
  visita: "🔎 Visita técnica",
  instalacao: "🔧 Instalação",
  manutencao: "🧽 Manutenção",
  homologacao: "📄 Homologação",
};

function Greeting({ staff, area, storeLabel }: { staff: Staff; area: string; storeLabel: string | null }) {
  const now = new Date();
  const h = Number(now.toLocaleString("en-US", { timeZone: TZ, hour: "2-digit", hour12: false })) % 24;
  const hello = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  return (
    <div className="mb-6">
      <h1 className="font-display text-2xl font-bold tracking-tight">
        {hello}, {staff.display_name ?? "equipe"}
      </h1>
      <p className="mt-1 text-sm text-muted">
        {now.toLocaleDateString("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" })} · <b className="text-ink">{area}</b>
        {storeLabel && <> · 🏬 {storeLabel}</>}
      </p>
    </div>
  );
}

function Actions({ items }: { items: Action[] }) {
  return (
    <Card className="p-4 sm:p-6">
      <h3 className="font-display text-base font-bold">Precisa de ação</h3>
      <div className="mt-3 space-y-2">
        {items.length === 0 && <p className="rounded-xl bg-green/10 px-3.5 py-3 text-sm text-[#0f5132]">✔ Tudo em dia.</p>}
        {items.map((a) => (
          <Link
            key={a.href + a.icon}
            href={a.href}
            className={"flex min-h-12 items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm transition hover:opacity-80 " + TONE[a.tone]}
          >
            <span aria-hidden>{a.icon}</span>
            <span className="flex-1">{a.text}</span>
            <span aria-hidden className="opacity-50">›</span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function Stat({ label, value, sub, href }: { label: string; value: number; sub?: string; href: string }) {
  return (
    <Link href={href} className="block rounded-2xl bg-white p-4 ring-1 ring-line transition hover:-translate-y-0.5 sm:p-5">
      <div className="text-[13px] text-muted">{label}</div>
      <div className="font-display mt-1.5 text-[24px] font-extrabold tracking-tight sm:text-[28px]">{value}</div>
      {sub && <div className="text-[12.5px] text-muted">{sub}</div>}
    </Link>
  );
}

type Appt = { id: string; kind: string; status: string; title: string; city: string | null; starts_at: string; staff: { user_id: string }[] };

/** Tela inicial de ☀️ Solar: pedidos de orçamento por situação e a agenda da semana. */
export async function SolarHome({ staff }: { staff: Staff }) {
  const supabase = await createClient();
  const scope = await getStoreScope(staff.user_id);
  const ids = storeFilterIds(scope);
  const storeLabel = scope.multi || !scope.canAll ? scope.current?.name ?? "todas as lojas" : null;
  const seesQuotes = can(staff, "solar", "read");
  const canWrite = can(staff, "solar", "write");

  const now = new Date();
  const since = new Date(now.getTime() - 30 * 86400000);
  // começo de hoje em Brasília
  const today = new Date(now.toLocaleDateString("sv-SE", { timeZone: TZ }) + "T00:00:00-03:00");
  const tomorrow = new Date(today.getTime() + 86400000);
  const weekEnd = new Date(today.getTime() + 7 * 86400000);

  let qQuotes = supabase.from("solar_quotes").select("status, handled_by, created_at, updated_at, closed_cents, closed_at, system_kwp, proposal_cents").limit(5000);
  // agenda: RLS mostra tudo para quem tem a área "Agenda" e só os próprios para o instalador escalado
  let qAppts = supabase
    .from("appointments")
    .select("id, kind, status, title, city, starts_at, ends_at, staff:appointment_staff(user_id)")
    .gte("starts_at", today.toISOString())
    .lt("starts_at", weekEnd.toISOString())
    .neq("status", "cancelado")
    .order("starts_at")
    .limit(50);
  if (ids) {
    qQuotes = qQuotes.in("store_id", ids);
    qAppts = qAppts.in("store_id", ids);
  }
  const [{ data: quotesData }, { data: apptsData }] = await Promise.all([seesQuotes ? qQuotes : Promise.resolve({ data: null }), qAppts]);

  const quotes = quotesData ?? [];
  // painel de gestão (0064/0065): meta do mês, funil e peças faltando para kits vendidos
  const month = monthInfo(now);
  let qGoals = supabase.from("store_goals").select("solar_cents");
  let qMiss = supabase.from("solar_quote_parts").select("quote_id, needed, reserved").eq("status", "reservado");
  if (ids) {
    qGoals = qGoals.in("store_id", ids);
    qMiss = qMiss.in("store_id", ids);
  }
  const [{ data: goalRows }, { data: missRows }] = await Promise.all([qGoals, seesQuotes ? qMiss : Promise.resolve({ data: null })]);
  const goalSolar = (goalRows ?? []).reduce((n, g) => n + (g.solar_cents ?? 0), 0) || null;
  const missing = (missRows ?? []).filter((p) => p.reserved < p.needed);
  const missingUnits = missing.reduce((n, p) => n + p.needed - p.reserved, 0);
  const missingQuotes = new Set(missing.map((p) => p.quote_id)).size;
  const wonMonth = quotes.filter((x) => x.status === "won" && x.closed_at && new Date(x.closed_at) >= month.start);
  const soldMonth = wonMonth.reduce((n, x) => n + (x.closed_cents ?? 0), 0);
  const kwpMonth = wonMonth.reduce((n, x) => n + Number(x.system_kwp ?? 0), 0);
  const pipeline = quotes.filter((x) => x.status === "sent").reduce((n, x) => n + (x.proposal_cents ?? 0), 0);
  const after = (iso: string, d: Date) => new Date(iso).getTime() >= d.getTime();
  const fresh = quotes.filter((x) => x.status === "new");
  const unassigned = fresh.filter((x) => !x.handled_by).length;
  const analyzing = quotes.filter((x) => x.status === "analyzing").length;
  const sent = quotes.filter((x) => x.status === "sent").length;
  const created30 = quotes.filter((x) => after(x.created_at, since)).length;
  const won30 = quotes.filter((x) => x.status === "won" && after(x.updated_at, since)).length;

  const appts = (apptsData ?? []) as unknown as Appt[];
  const todayCount = appts.filter((a) => new Date(a.starts_at) < tomorrow && a.status !== "concluido").length;
  // passou do horário sem atualizar o status (0073)
  const overdue = appts.filter((a) => (a.status === "agendado" || a.status === "em_andamento") && new Date((a as { ends_at?: string }).ends_at ?? a.starts_at) < now).length;

  const actions: Action[] = [];
  if (seesQuotes && unassigned)
    actions.push({ tone: "bad", icon: "📥", text: <><b>{unassigned} pedido(s) novo(s)</b> sem ninguém atendendo</>, href: "/admin/solar?aba=new" });
  if (todayCount) actions.push({ tone: "info", icon: "📅", text: <><b>{todayCount} compromisso(s)</b> hoje na agenda</>, href: "/admin/agenda" });
  if (overdue) actions.push({ tone: "bad", icon: "⏰", text: <><b>{overdue} compromisso(s)</b> passaram do horário: atualize o status</>, href: "/admin/agenda" });
  if (seesQuotes && sent)
    actions.push({ tone: "warn", icon: "⏳", text: <><b>{sent} orçamento(s) enviado(s)</b> esperando a resposta do cliente</>, href: "/admin/solar?aba=sent" });
  if (missingUnits)
    actions.push({ tone: "bad", icon: "🛒", text: <><b>{missingQuotes} pedido(s) fechado(s)</b> aguardando material · comprar {missingUnits} item(ns)</>, href: "/admin/estoque#comprar" });

  return (
    <>
      <Greeting staff={staff} area="☀️ Energia solar" storeLabel={storeLabel} />
      <PushNudge />
      {seesQuotes && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Stat label="Novos" value={fresh.length} sub={unassigned ? unassigned + " sem ninguém atendendo" : "todos já têm alguém"} href="/admin/solar?aba=new" />
          <Stat label="Em análise" value={analyzing} href="/admin/solar?aba=analyzing" />
          <Stat label="Orçamento enviado" value={sent} sub="esperando o cliente" href="/admin/solar?aba=sent" />
          <Stat label="Fechados · 30 dias" value={won30} sub={"de " + created30 + " pedido(s) no período"} href="/admin/solar?aba=won" />
        </div>
      )}
      {seesQuotes && (
        <div className="mb-5 grid gap-3 sm:gap-4 md:grid-cols-2">
          <GoalCard title={`Meta de ${month.label} · Energia solar`} sold={soldMonth} goal={goalSolar} canEdit={can(staff, "stores", "write")} />
          <div className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
            <div className="text-[13px] text-muted">Funil de vendas</div>
            {(() => {
              const steps: [string, number][] = [["Recebidos · 30 dias", created30], ["Em análise", analyzing], ["Orçamento enviado", sent], ["Fechados · 30 dias", won30]];
              const max = Math.max(1, ...steps.map((s) => s[1]));
              return (
                <div className="mt-2 space-y-2">
                  {steps.map(([l, n]) => (
                    <div key={l}>
                      <div className="flex justify-between text-[12.5px]"><span>{l}</span><b>{n}</b></div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-line-2">
                        <i className="block h-full rounded-full bg-brand" style={{ width: `${(n / max) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
            <p className="mt-3 text-[12.5px] text-muted">
              Conversão: <b className="text-ink">{created30 ? Math.round((won30 / created30) * 100) : 0}%</b> · Em negociação:{" "}
              <b className="text-ink">{brl(pipeline)}</b>
              {kwpMonth > 0 && <> · {kwpMonth.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kWp vendidos no mês</>}
            </p>
          </div>
        </div>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[2fr_1fr]">
        <Card className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold">Agenda · próximos 7 dias</h3>
            <Link href="/admin/agenda" className={btn("ghost", "sm")}>
              Abrir agenda
            </Link>
          </div>
          {appts.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Nada marcado para os próximos 7 dias.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line-2">
              {appts.map((a) => (
                <li key={a.id}>
                  <Link href={"/admin/agenda/" + a.id} className="flex items-center gap-3 py-2.5 text-sm hover:text-blue-700">
                    <span className="w-[118px] shrink-0 text-[13px] text-muted sm:w-[150px]">{fmtDayTime(a.starts_at)}</span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">{a.title}</b>
                      <span className="block truncate text-[12.5px] text-muted">{[KIND[a.kind] ?? a.kind, a.city].filter(Boolean).join(" · ")}</span>
                    </span>
                    {a.staff.some((s) => s.user_id === staff.user_id) && (
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">você</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-4">
          <Actions items={actions} />
          {canWrite && (
            <Link href="/admin/solar/novo" className={btn("primary") + " w-full justify-center"}>
              + Novo orçamento
            </Link>
          )}
        </div>
      </div>
    </>
  );
}

const SHORTCUTS = [
  { href: "/admin/clientes", icon: "👤", label: "Clientes", desc: "Contatos, compras e exportação.", module: "customers" },
  { href: "/admin/suporte", icon: "🛠️", label: "Suporte", desc: "Chamados de manutenção, garantia e dúvidas.", module: "support" },
  { href: "/admin/lojas", icon: "🏬", label: "Lojas", desc: "Endereço, WhatsApp, horário e mapa de cada loja.", module: "stores" },
  { href: "/admin/areas", icon: "🗺️", label: "Áreas atendidas", desc: "CEPs e taxas de entrega.", module: "areas" },
  { href: "/admin/equipe", icon: "🔐", label: "Equipe e cargos", desc: "Pessoas, cargos e permissões.", module: "staff" },
  { href: "/admin/config", icon: "⚙️", label: "Configurações", desc: "Pix, parcelas, prazos e selo do dono.", module: "settings" },
];

/** Tela inicial de ⚙️ Geral (visual novo de 08/12/2026): dia e mês, o que precisa de ação, receita, metas, agenda e últimas vendas. */
export async function GeralHome({ staff }: { staff: Staff }) {
  const supabase = await createClient();
  const scope = await getStoreScope(staff.user_id);
  const ids = storeFilterIds(scope);
  const storeLabel = scope.multi || !scope.canAll ? scope.current?.name ?? "todas as lojas" : null;
  const seesMob = can(staff, "orders", "read");
  const seesSol = can(staff, "solar", "read");
  const seesAgenda = can(staff, "agenda", "read");
  const canGoals = can(staff, "stores", "write");

  // datas no horário de Brasília
  const now = new Date();
  const today = now.toLocaleDateString("sv-SE", { timeZone: TZ });
  const DAY = 86400000;
  const todayStart = new Date(`${today}T00:00:00-03:00`);
  const tomorrow = new Date(todayStart.getTime() + DAY);
  const yesterday = new Date(todayStart.getTime() - DAY);
  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00-03:00`);
  const prevMonthStart = new Date(`${shiftMonth(today.slice(0, 7), -1)}-01T00:00:00-03:00`);
  const prevSamePoint = new Date(prevMonthStart.getTime() + (now.getTime() - monthStart.getTime()));
  const dayOfMonth = Number(today.slice(8, 10));
  const daysInMonth = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();
  const monthLabel = now.toLocaleDateString("pt-BR", { timeZone: TZ, month: "long" });

  let qO = supabase
    .from("orders")
    .select("id, number, store_id, total_cents, status, paid_at, created_at, items:order_items(product_name)")
    .gte("created_at", new Date(prevMonthStart.getTime() - 15 * DAY).toISOString())
    .limit(5000);
  let qS = supabase.from("solar_quotes").select("id, code, name, store_id, closed_cents, closed_at").eq("status", "won").gte("closed_at", prevMonthStart.toISOString()).limit(5000);
  let qOpen = supabase.from("solar_quotes").select("status, handled_by").in("status", ["new", "analyzing", "sent"]).limit(5000);
  let qSep = supabase.from("orders").select("status").in("status", ["paid", "preparing", "ready_for_pickup", "out_for_delivery"]).limit(5000);
  let qG = supabase.from("store_goals").select("store_id, mobilidade_cents, solar_cents");
  let qA = supabase
    .from("appointments")
    .select("id, kind, status, title, city, starts_at, ends_at")
    .gte("starts_at", new Date(now.getTime() - 14 * DAY).toISOString())
    .lt("starts_at", tomorrow.toISOString())
    .neq("status", "cancelado")
    .order("starts_at")
    .limit(500);
  let qP = supabase.from("solar_quote_parts").select("quote_id, needed, reserved").eq("status", "reservado").limit(5000);
  let qT = supabase.from("support_tickets").select("*", { count: "exact", head: true }).or("status.eq.open,staff_unread.eq.true");
  if (ids) {
    qO = qO.in("store_id", ids);
    qS = qS.in("store_id", ids);
    qOpen = qOpen.in("store_id", ids);
    qSep = qSep.in("store_id", ids);
    qG = qG.in("store_id", ids);
    qA = qA.in("store_id", ids);
    qP = qP.in("store_id", ids);
    qT = qT.in("store_id", ids);
  }
  const rows = async <T,>(on: boolean, q: PromiseLike<{ data: T[] | null }>) => (on ? ((await q).data ?? []) : []);
  const [orders, wins, openQ, sepO, goals, appts, parts, tickets] = await Promise.all([
    rows(seesMob, qO),
    rows(seesSol, qS),
    rows(seesSol, qOpen),
    rows(seesMob, qSep),
    rows(true, qG),
    rows(seesAgenda, qA),
    rows(seesSol, qP),
    can(staff, "support", "read") ? qT.then((r) => r.count ?? 0) : Promise.resolve(0),
  ]);

  // vendas: Mobilidade pela data do pagamento; Solar pela data do fechamento
  type Sale = { at: Date; cents: number; area: "mob" | "sol"; label: string; href: string };
  const sales: Sale[] = [];
  for (const o of orders)
    if (PAID.includes(o.status))
      sales.push({
        at: new Date(o.paid_at ?? o.created_at ?? 0),
        cents: o.total_cents,
        area: "mob",
        label: `#${o.number} · ${(o.items as { product_name: string }[] | null)?.[0]?.product_name ?? "pedido"}`,
        href: `/admin/pedidos/${o.id}`,
      });
  for (const q of wins)
    if (q.closed_at) sales.push({ at: new Date(q.closed_at), cents: q.closed_cents ?? 0, area: "sol", label: `${q.code ?? "Solar"} · ${q.name}`, href: `/admin/solar/${q.id}` });
  const sum = (from: Date, to: Date, area?: "mob" | "sol") =>
    sales.filter((s) => s.at >= from && s.at < to && (!area || s.area === area)).reduce((n, s) => n + s.cents, 0);
  const daysOf = (start: Date, count: number) => Array.from({ length: count }, (_, i) => new Date(start.getTime() + i * DAY));
  const perDay = (days: Date[], area?: "mob" | "sol") => days.map((d) => sum(d, new Date(d.getTime() + DAY), area));
  const monthDays = daysOf(monthStart, dayOfMonth);
  const last7 = daysOf(new Date(todayStart.getTime() - 6 * DAY), 7);

  const todayTotal = sum(todayStart, tomorrow);
  const monthTotal = sum(monthStart, tomorrow);
  const mobMonth = sum(monthStart, tomorrow, "mob");
  const solMonth = sum(monthStart, tomorrow, "sol");
  const openCount = openQ.length;
  const newCount = openQ.filter((q) => q.status === "new").length;
  const unassigned = openQ.filter((q) => q.status === "new" && !q.handled_by).length;
  const toSeparate = sepO.filter((o) => o.status === "paid" || o.status === "preparing").length;
  const toDeliver = sepO.length - toSeparate;
  const overdue = appts.filter((a) => (a.status === "agendado" || a.status === "em_andamento") && new Date(a.ends_at) < now).length;
  const todayAppts = appts.filter((a) => new Date(a.starts_at) >= todayStart);
  const missing = parts.filter((p) => p.reserved < p.needed);
  const missingQuotes = new Set(missing.map((p) => p.quote_id)).size;
  const missingUnits = missing.reduce((n, p) => n + p.needed - p.reserved, 0);

  const actions: Action[] = [];
  if (overdue) actions.push({ tone: "bad", icon: "⏰", text: <><b>{overdue} compromisso(s)</b> passaram do horário: atualize o status</>, href: "/admin/agenda" });
  if (missingQuotes) actions.push({ tone: "warn", icon: "🛒", text: <><b>{missingQuotes} pedido(s)</b> aguardando material · comprar {missingUnits}</>, href: "/admin/estoque#comprar" });
  if (unassigned) actions.push({ tone: "info", icon: "☀️", text: <><b>{unassigned} orçamento(s) novo(s)</b> para assumir</>, href: "/admin/solar?aba=new" });
  if (toSeparate) actions.push({ tone: "info", icon: "📦", text: <><b>{toSeparate} pedido(s)</b> para separar</>, href: "/admin/pedidos" });
  if (tickets) actions.push({ tone: "warn", icon: "🛠️", text: <><b>{tickets} chamado(s)</b> abertos ou com mensagem nova</>, href: "/admin/suporte" });

  // metas das lojas (0065) com o ritmo do mês
  const goalMob = goals.reduce((n, g) => n + (g.mobilidade_cents ?? 0), 0);
  const goalSol = goals.reduce((n, g) => n + (g.solar_cents ?? 0), 0);
  const elapsed = dayOfMonth / daysInMonth;
  const goalRow = (name: string, sold: number, goal: number, color: string) =>
    goal ? (
      <ProgressRow
        key={name}
        label={name}
        pct={(sold / goal) * 100}
        color={color}
        right={`${Math.round((sold / goal) * 100)}% · ritmo ${Math.round((sold / elapsed / goal) * 100)}%`}
      />
    ) : null;
  const storesShown = scope.stores.filter((s) => !ids || ids.includes(s.id));
  const byStore = (id: string) => sales.filter((s) => s.at >= monthStart && (s.area === "mob" ? orders.some((o) => o.id === s.href.split("/").pop() && o.store_id === id) : wins.some((q) => q.id === s.href.split("/").pop() && q.store_id === id))).reduce((n, s) => n + s.cents, 0);
  const links = SHORTCUTS.filter((s) => can(staff, s.module, "read"));
  const series = [
    ...(seesMob ? [{ name: "Mobilidade", color: DASH_COLORS.blue, points: perDay(monthDays, "mob") }] : []),
    ...(seesSol ? [{ name: "Energia solar", color: DASH_COLORS.orange, points: perDay(monthDays, "sol") }] : []),
  ];

  return (
    <>
      <Greeting staff={staff} area="⚙️ Geral" storeLabel={storeLabel} />
      <PushNudge />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(seesMob || seesSol) && (
          <KpiCard
            icon="💰"
            label="Vendas hoje"
            value={brl(todayTotal)}
            badge={deltaBadge(todayTotal, sum(yesterday, todayStart), "vs ontem")}
            spark={perDay(last7)}
            sub="últimos 7 dias"
          />
        )}
        {(seesMob || seesSol) && (
          <KpiCard
            icon="📅"
            label={`Vendas em ${monthLabel}`}
            value={brl(monthTotal)}
            badge={deltaBadge(monthTotal, sum(prevMonthStart, prevSamePoint), "vs mês passado")}
            spark={perDay(monthDays)}
            href="/admin/relatorios?periodo=mes"
          />
        )}
        {seesSol && (
          <KpiCard
            icon="☀️"
            label="Orçamentos abertos"
            value={openCount}
            badge={newCount ? { text: `${newCount} novo(s)`, tone: "warn" } : null}
            sub="novos, em análise e enviados"
            href="/admin/solar"
            color={DASH_COLORS.orange}
          />
        )}
        {seesMob && (
          <KpiCard
            icon="📦"
            label="Pedidos em andamento"
            value={toSeparate}
            badge={toDeliver ? { text: `${toDeliver} para entregar`, tone: "info" } : null}
            sub="pagos para separar"
            href="/admin/pedidos"
          />
        )}
      </div>

      <div className="mb-4 grid items-start gap-3 xl:grid-cols-[1.6fr_1fr]">
        {series.length > 0 ? (
          <DashCard title={`Receita de ${monthLabel}`} right={<Legend items={series} />}>
            <AreaChart series={series} labels={monthDays.map((d) => d.toLocaleDateString("pt-BR", { timeZone: TZ, day: "numeric", month: "short" }))} format={brl} />
          </DashCard>
        ) : (
          <div />
        )}
        <Actions items={actions} />
      </div>

      <div className="mb-4 grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {(seesMob || seesSol) && (
          <DashCard
            title={`Metas de ${monthLabel}`}
            right={canGoals ? <Link href="/admin/metas" className="font-medium text-blue-700 hover:underline">Editar metas</Link> : undefined}
          >
            <div className="space-y-3">
              {seesMob && goalRow("🛵 Mobilidade", mobMonth, goalMob, DASH_COLORS.blue)}
              {seesSol && goalRow("☀️ Energia solar", solMonth, goalSol, DASH_COLORS.orange)}
              {!(seesMob && goalMob) && !(seesSol && goalSol) && <p className="text-[13px] text-muted">Nenhuma meta definida para este mês.</p>}
              {storesShown.length > 1 &&
                storesShown.map((s) => {
                  const g = goals.find((x) => x.store_id === s.id);
                  const goal = (seesMob ? g?.mobilidade_cents ?? 0 : 0) + (seesSol ? g?.solar_cents ?? 0 : 0);
                  const sold = byStore(s.id);
                  return (
                    <ProgressRow
                      key={s.id}
                      label={`🏬 ${s.name}`}
                      pct={goal ? (sold / goal) * 100 : 0}
                      color="var(--color-ink-2)"
                      right={goal ? `${brl(sold)} · ${Math.round((sold / goal) * 100)}%` : brl(sold)}
                    />
                  );
                })}
            </div>
          </DashCard>
        )}
        {seesAgenda && (
          <DashCard title="Agenda de hoje" right={<Link href="/admin/agenda" className="font-medium text-blue-700 hover:underline">Ver agenda</Link>}>
            {todayAppts.length === 0 ? (
              <p className="text-[13px] text-muted">Nada marcado para hoje.</p>
            ) : (
              <ul className="space-y-2 text-[13.5px]">
                {todayAppts.slice(0, 6).map((a) => (
                  <li key={a.id}>
                    <Link href={`/admin/agenda/${a.id}`} className="flex gap-3 hover:text-blue-700">
                      <span className="w-11 shrink-0 text-muted">
                        {new Date(a.starts_at).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <span className="min-w-0 truncate">
                        {KIND[a.kind] ?? a.title}
                        {a.city && <span className="text-muted"> · {a.city}</span>}
                        {a.status === "concluido" && <span className="text-green"> · ✔</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </DashCard>
        )}
        {(seesMob || seesSol) && (
          <DashCard title="Últimas vendas">
            {sales.length === 0 ? (
              <p className="text-[13px] text-muted">Nenhuma venda ainda.</p>
            ) : (
              <ul className="divide-y divide-line-2 text-[13.5px]">
                {[...sales]
                  .sort((a, b) => b.at.getTime() - a.at.getTime())
                  .slice(0, 6)
                  .map((s) => (
                    <li key={s.href}>
                      <Link href={s.href} className="flex items-center justify-between gap-3 py-2 hover:text-blue-700">
                        <span className="min-w-0 truncate">
                          <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: s.area === "mob" ? DASH_COLORS.blue : DASH_COLORS.orange }} aria-hidden />
                          {s.label}
                        </span>
                        <b className="shrink-0">{brl(s.cents)}</b>
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </DashCard>
        )}
      </div>

      {links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map((s) => (
            <Link key={s.href} href={s.href} className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[13px] ring-1 ring-line hover:ring-line-2">
              <span aria-hidden>{s.icon}</span>
              {s.label}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
