import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";
import { fmtWith } from "@/lib/format";
import {
  KINDS, STATUS, addDays, dayKey, dayLabel, hourLabel, monthGrid, rangeOf, shiftMonth, weekStart,
  type AppointmentKind, type AppointmentStatus,
} from "@/lib/agenda";
import { Card, Flash, PageHeader, btn } from "@/components/admin/ui";

export const metadata = { title: "Agenda" };

type Ap = {
  id: string;
  kind: AppointmentKind;
  status: AppointmentStatus;
  title: string;
  city: string | null;
  starts_at: string;
  ends_at: string;
  staff: { user_id: string }[];
};

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; data?: string; dia?: string; minha?: string; ok?: string; erro?: string }>;
}) {
  const me = await getStaff();
  if (!me) redirect("/admin/entrar");
  const sp = await searchParams;
  const canRead = can(me, "agenda", "read");
  const canWrite = can(me, "agenda", "write");
  const view = sp.vista === "mes" ? "mes" : "semana";
  const today = dayKey(new Date());
  const pick = sp.data ?? sp.dia ?? "";
  const base = /^\d{4}-\d{2}-\d{2}$/.test(pick) ? pick : today;
  const mine = sp.minha === "1" || !canRead; // sem a área: só os compromissos em que está escalado

  const days = view === "mes" ? monthGrid(base) : Array.from({ length: 7 }, (_, i) => addDays(weekStart(base), i));
  const { start, end } = rangeOf(days);
  const scope = await getStoreScope(me.user_id);
  const storeIds = storeFilterIds(scope);
  const supabase = await createClient();
  let q = supabase
    .from("appointments")
    .select("id, kind, status, title, city, starts_at, ends_at, staff:appointment_staff(user_id)")
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString())
    .order("starts_at");
  if (storeIds && canRead) q = q.in("store_id", storeIds);
  const [{ data }, { data: staffRows }] = await Promise.all([q, createServiceClient().from("staff_users").select("user_id, display_name")]);
  let aps = (data ?? []) as unknown as Ap[];
  if (mine) aps = aps.filter((a) => a.staff.some((s) => s.user_id === me.user_id));
  const names = new Map((staffRows ?? []).map((s) => [s.user_id, (s.display_name ?? "Equipe").split(" ")[0]]));
  const byDay = new Map<string, Ap[]>();
  for (const a of aps) {
    const k = dayKey(new Date(a.starts_at));
    byDay.set(k, [...(byDay.get(k) ?? []), a]);
  }

  const qs = (o: Record<string, string>) => {
    const p = new URLSearchParams({ vista: view, data: base, ...(mine && canRead ? { minha: "1" } : {}), ...o });
    return `/admin/agenda?${p}`;
  };
  const prev = view === "mes" ? shiftMonth(base, -1) : addDays(base, -7);
  const next = view === "mes" ? shiftMonth(base, 1) : addDays(base, 7);
  const title =
    view === "mes"
      ? fmtWith(new Date(`${base}T12:00:00-03:00`), { month: "long", year: "numeric" })
      : `${dayLabel(days[0]).split(", ").pop()} a ${dayLabel(days[6]).split(", ").pop()}`;

  const Item = ({ a, compact }: { a: Ap; compact?: boolean }) => (
    <Link
      href={`/admin/agenda/${a.id}`}
      className={`block rounded-xl px-2.5 py-2 text-[12.5px] ring-1 transition hover:brightness-95 ${KINDS[a.kind].cls} ${a.status === "cancelado" ? "line-through opacity-50" : ""}`}
    >
      <span className="font-semibold">
        {hourLabel(new Date(a.starts_at))} {KINDS[a.kind].icon}
      </span>{" "}
      {compact ? null : <span className="font-semibold">{a.title}</span>}
      {!compact && (
        <span className="mt-0.5 block text-[11.5px] opacity-75">
          {[a.city, (a.status === "agendado" || a.status === "em_andamento") && new Date((a as { ends_at?: string }).ends_at ?? a.starts_at) < new Date() ? "⏰ atualize" : STATUS[a.status].label, a.staff.map((s) => names.get(s.user_id)).filter(Boolean).join(", ")].filter(Boolean).join(" · ")}
        </span>
      )}
      {compact && <span className="block truncate">{a.title}</span>}
    </Link>
  );

  return (
    <>
      <PageHeader
        title={mine && !canRead ? "Minha agenda" : "Agenda"}
        desc="Visitas técnicas, instalações, manutenções e homologações. Quem é escalado recebe aviso no celular e lembrete na véspera, às 18h."
        actions={canWrite ? <Link href={`/admin/agenda/novo?data=${base}`} className={btn("dark", "sm")}>+ Novo compromisso</Link> : undefined}
      />
      <Flash ok={sp.ok} erro={sp.erro} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={qs({ data: prev })} className={btn("ghost", "sm")} aria-label="Anterior">‹</Link>
        <Link href={qs({ data: today })} className={btn("default", "sm")}>Hoje</Link>
        <Link href={qs({ data: next })} className={btn("ghost", "sm")} aria-label="Próxima">›</Link>
        <b className="ml-1 text-[15px] first-letter:uppercase">{title}</b>
        <span className="flex-1" />
        <Link href={qs({ vista: "semana" })} className={btn(view === "semana" ? "dark" : "ghost", "sm")}>Semana</Link>
        <Link href={qs({ vista: "mes" })} className={btn(view === "mes" ? "dark" : "ghost", "sm")}>Mês</Link>
        {canRead && (
          <Link href={qs(mine ? {} : { minha: "1" })} className={btn(mine ? "soft" : "ghost", "sm")}>
            {mine ? "✓ Só os meus" : "Só os meus"}
          </Link>
        )}
      </div>

      {view === "semana" ? (
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((k) => (
            <Card key={k} className={`p-3 ${k === today ? "ring-2 ring-brand/40" : ""}`}>
              <b className={`block text-[13px] first-letter:uppercase ${k === today ? "text-brand-700" : ""}`}>{dayLabel(k)}</b>
              <div className="mt-2 space-y-1.5">
                {(byDay.get(k) ?? []).map((a) => <Item key={a.id} a={a} />)}
                {!(byDay.get(k) ?? []).length && <p className="text-[12px] text-muted">—</p>}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line-2 text-center text-[11.5px] font-semibold uppercase text-muted">
            {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => <span key={d} className="py-2">{d}</span>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((k) => {
              const list = byDay.get(k) ?? [];
              const out = k.slice(0, 7) !== base.slice(0, 7);
              return (
                <Link
                  key={k}
                  href={qs({ vista: "semana", data: k })}
                  className={`min-h-[86px] border-b border-r border-line-2 p-1.5 text-left transition hover:bg-bg/70 sm:min-h-[112px] ${out ? "bg-bg/40 text-muted" : ""}`}
                >
                  <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] ${k === today ? "bg-brand font-bold text-[#14161A]" : ""}`}>
                    {Number(k.slice(8))}
                  </span>
                  <div className="mt-1 hidden space-y-1 sm:block">
                    {list.slice(0, 2).map((a) => (
                      <span key={a.id} className={`block truncate rounded-md px-1.5 py-0.5 text-[11px] ring-1 ${KINDS[a.kind].cls} ${a.status === "cancelado" ? "line-through opacity-50" : ""}`}>
                        {hourLabel(new Date(a.starts_at))} {KINDS[a.kind].icon} {a.title}
                      </span>
                    ))}
                    {list.length > 2 && <span className="block text-[11px] text-muted">+{list.length - 2}</span>}
                  </div>
                  {list.length > 0 && <span className="mt-1 block text-[11px] font-semibold text-brand-700 sm:hidden">{list.length} ●</span>}
                </Link>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}
