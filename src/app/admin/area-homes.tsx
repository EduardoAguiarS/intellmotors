import Link from "next/link";
import type { ReactNode } from "react";
import { can, type getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TZ, fmtDayTime } from "@/lib/format";
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";
import { Card, btn } from "@/components/admin/ui";
import { PushNudge } from "@/components/admin/push-settings";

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

  let qQuotes = supabase.from("solar_quotes").select("status, handled_by, created_at, updated_at").limit(5000);
  // agenda: RLS mostra tudo para quem tem a área "Agenda" e só os próprios para o instalador escalado
  let qAppts = supabase
    .from("appointments")
    .select("id, kind, status, title, city, starts_at, staff:appointment_staff(user_id)")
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
  const after = (iso: string, d: Date) => new Date(iso).getTime() >= d.getTime();
  const fresh = quotes.filter((x) => x.status === "new");
  const unassigned = fresh.filter((x) => !x.handled_by).length;
  const analyzing = quotes.filter((x) => x.status === "analyzing").length;
  const sent = quotes.filter((x) => x.status === "sent").length;
  const created30 = quotes.filter((x) => after(x.created_at, since)).length;
  const won30 = quotes.filter((x) => x.status === "won" && after(x.updated_at, since)).length;

  const appts = (apptsData ?? []) as unknown as Appt[];
  const todayCount = appts.filter((a) => new Date(a.starts_at) < tomorrow).length;

  const actions: Action[] = [];
  if (seesQuotes && unassigned)
    actions.push({ tone: "bad", icon: "📥", text: <><b>{unassigned} pedido(s) novo(s)</b> sem ninguém atendendo</>, href: "/admin/solar?aba=new" });
  if (todayCount) actions.push({ tone: "info", icon: "📅", text: <><b>{todayCount} compromisso(s)</b> hoje na agenda</>, href: "/admin/agenda" });
  if (seesQuotes && sent)
    actions.push({ tone: "warn", icon: "⏳", text: <><b>{sent} orçamento(s) enviado(s)</b> esperando a resposta do cliente</>, href: "/admin/solar?aba=sent" });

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

/** Tela inicial de ⚙️ Geral: o que precisa de ação e atalhos das telas gerais. */
export async function GeralHome({ staff }: { staff: Staff }) {
  const supabase = await createClient();
  const scope = await getStoreScope(staff.user_id);
  const ids = storeFilterIds(scope);
  const storeLabel = scope.multi || !scope.canAll ? scope.current?.name ?? "todas as lojas" : null;

  let qTickets = supabase.from("support_tickets").select("*", { count: "exact", head: true }).or("status.eq.open,staff_unread.eq.true");
  if (ids) qTickets = qTickets.in("store_id", ids);
  const { count: tickets } = can(staff, "support", "read") ? await qTickets : { count: 0 };

  const actions: Action[] = [];
  if (tickets) actions.push({ tone: "warn", icon: "🛠️", text: <><b>{tickets} chamado(s)</b> abertos ou com mensagem nova</>, href: "/admin/suporte" });
  const links = SHORTCUTS.filter((s) => can(staff, s.module, "read"));

  return (
    <>
      <Greeting staff={staff} area="⚙️ Geral" storeLabel={storeLabel} />
      <PushNudge />
      <div className="grid items-start gap-5 xl:grid-cols-[2fr_1fr]">
        <div className="grid gap-3 sm:grid-cols-2">
          {links.map((s) => (
            <Link key={s.href} href={s.href} className="flex items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-line transition hover:-translate-y-0.5 sm:p-5">
              <span aria-hidden className="text-[24px]">{s.icon}</span>
              <span>
                <b className="block text-[15px]">{s.label}</b>
                <span className="mt-0.5 block text-[13px] text-muted">{s.desc}</span>
              </span>
            </Link>
          ))}
        </div>
        <Actions items={actions} />
      </div>
    </>
  );
}
