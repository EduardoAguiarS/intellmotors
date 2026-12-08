import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { brl, fmtDate } from "@/lib/format";
import { loadPayouts, pendingAdjustments } from "@/lib/commission-payouts";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { markCommissionPaid } from "./actions";
import { bpToPct, commissionOf, monthRange, shiftMonth, type Comp, type Sales } from "@/lib/commission";
import { loadPerformance } from "@/lib/performance";
import { Card, Flash, PageHeader, btn } from "@/components/admin/ui";
import { GoalCard } from "@/components/admin/goal-card";
import { PersonLink } from "@/components/admin/person-link";

export const metadata = { title: "Desempenho" };

type CompRow = Comp & { user_id: string; salary_cents: number | null; goal_mob_cents: number | null; goal_sol_cents: number | null };
type Calc = ReturnType<typeof commissionOf>;
type Area = "geral" | "mobilidade" | "solar";

const TABS: { key: Area; label: string }[] = [
  { key: "geral", label: "Visão geral" },
  { key: "mobilidade", label: "🛵 Mobilidade" },
  { key: "solar", label: "☀️ Energia solar" },
];

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function missingText(k: Calc) {
  return k.missing?.kind === "count"
    ? `faltam ${k.missing.value} venda(s) para liberar ${brl(k.potential)}`
    : `faltam ${brl(k.missing?.value ?? 0)} em vendas para liberar ${brl(k.potential)}`;
}

function commissionText(k: Calc, c: Comp | null) {
  if (!c || (c.commission_mob_bp === 0 && c.commission_sol_bp === 0)) return "sem comissão cadastrada";
  if (k.reached) return `${bpToPct(c.commission_mob_bp)}% mobilidade · ${bpToPct(c.commission_sol_bp)}% solar`;
  return missingText(k);
}

/** Números de uma área: vendas, quantidade, meta e comissão da área (o mínimo do mês conta as duas áreas). */
function ofArea(s: Sales, c: CompRow | null, a: "mobilidade" | "solar") {
  const k = commissionOf(s, c);
  const mob = a === "mobilidade";
  const cents = mob ? s.mobCents : s.solCents;
  const bp = c ? (mob ? c.commission_mob_bp : c.commission_sol_bp) : 0;
  const potential = Math.round((cents * bp) / 10000);
  return {
    cents,
    n: (mob ? s.mobCount : s.solCount) ?? 0,
    goal: (mob ? c?.goal_mob_cents : c?.goal_sol_cents) ?? null,
    bp,
    commission: k.reached ? potential : 0,
    note: !c || bp === 0 ? "sem comissão nesta área" : k.reached ? `${bpToPct(bp)}% sobre ${brl(cents)}` : `${missingText(k)} (o mínimo soma as duas áreas)`,
  };
}

/**
 * Desempenho (0069; só em Geral, com abas por área desde 07/12/2026): vendas do mês, meta pessoal e comissão.
 * Cada pessoa vê só o dela; quem tem "ver metas, vendas, salário e comissão da equipe" vê a tabela de todos.
 */
export default async function DesempenhoPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; area?: string; ok?: string; erro?: string }>;
}) {
  const me = await getStaff();
  if (!me) redirect("/admin/entrar");
  const sp = await searchParams;
  const m = monthRange(sp.mes);
  const area: Area = sp.area === "mobilidade" || sp.area === "solar" ? sp.area : "geral";
  const href = (o: { mes?: string; area?: Area }) => {
    const p = new URLSearchParams();
    const mes = o.mes ?? (m.current ? undefined : m.ym);
    const a = o.area ?? area;
    if (mes) p.set("mes", mes);
    if (a !== "geral") p.set("area", a);
    const s = p.toString();
    return `/admin/desempenho${s ? `?${s}` : ""}`;
  };
  const team = can(me, "staff", "team");
  const canEdit = team && can(me, "staff", "write");
  const db = createServiceClient();

  let qStaff = db.from("staff_users").select("user_id, display_name, role:roles(name)").eq("active", true);
  let qComp = db.from("staff_compensation").select("*");
  if (!team) {
    qStaff = qStaff.eq("user_id", me.user_id);
    qComp = qComp.eq("user_id", me.user_id);
  }
  const [{ data: staffRows }, { data: compRows }, perf] = await Promise.all([qStaff, qComp, loadPerformance(team ? null : [me.user_id], m)]);
  // comissão paga (0076): pagamentos deste mês e ajustes de meses já pagos
  const [payoutRows, adjustments] = await Promise.all([loadPayouts(team ? null : [me.user_id], m.ym), pendingAdjustments(team ? null : [me.user_id], m.ym)]);
  const payouts = new Map(payoutRows.map((x) => [x.user_id, x]));
  type P = { user_id: string; display_name: string | null; role: { name: string } | { name: string }[] | null };
  const people = ((staffRows ?? []) as unknown as P[])
    .map((p) => ({ id: p.user_id, name: p.display_name?.trim() || "Sem nome", role: (Array.isArray(p.role) ? p.role[0] : p.role)?.name ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const comps = new Map(((compRows ?? []) as unknown as CompRow[]).map((c) => [c.user_id, c]));
  const zero: Sales = { mobCents: 0, solCents: 0, count: 0, mobCount: 0, solCount: 0 };
  const mine = perf.get(me.user_id) ?? zero;
  const myComp = comps.get(me.user_id) ?? null;
  const myCalc = commissionOf(mine, myComp);

  return (
    <>
      <PageHeader
        title="Desempenho"
        desc={`Vendas, metas e comissão · ${m.label}. ${team ? "Você vê a equipe toda." : "Só você e o gestor veem os seus números."}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={href({ mes: shiftMonth(m.ym, -1) })} className={btn("default", "sm")}>← Mês anterior</Link>
            {!m.current && <Link href={href({ mes: shiftMonth(m.ym, 1) })} className={btn("default", "sm")}>Próximo mês →</Link>}
          </div>
        }
      />
      <Flash ok={sp.ok} erro={sp.erro} />

      <nav className="mb-5 flex flex-wrap gap-1 rounded-full bg-white p-1 ring-1 ring-line sm:inline-flex" aria-label="Área">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href({ area: t.key })}
            className={`rounded-full px-4 py-1.5 text-[13.5px] font-medium ${area === t.key ? "bg-ink text-white" : "text-ink-2 hover:bg-bg"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <h2 className="mb-3 font-display text-base font-bold">Meu mês</h2>
      {area === "geral" ? (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {m.current && myComp?.goal_mob_cents ? (
            <GoalCard title="🛵 Minha meta · Mobilidade" sold={mine.mobCents} goal={myComp.goal_mob_cents} />
          ) : (
            <Stat label="🛵 Mobilidade" value={brl(mine.mobCents)} sub={myComp?.goal_mob_cents ? `meta ${brl(myComp.goal_mob_cents)}` : "vendas pagas, sem o frete"} />
          )}
          {m.current && myComp?.goal_sol_cents ? (
            <GoalCard title="☀️ Minha meta · Energia solar" sold={mine.solCents} goal={myComp.goal_sol_cents} />
          ) : (
            <Stat label="☀️ Energia solar" value={brl(mine.solCents)} sub={myComp?.goal_sol_cents ? `meta ${brl(myComp.goal_sol_cents)}` : "valor fechado"} />
          )}
          <Stat label={`💰 Comissão · ${mine.count} venda(s)`} value={brl(myCalc.cents)} sub={commissionText(myCalc, myComp)} />
          {myComp?.salary_cents != null ? (
            <Stat label="Salário + comissão" value={brl(myComp.salary_cents + myCalc.cents)} sub={`salário ${brl(myComp.salary_cents)}`} />
          ) : (
            <Stat label="Vendas no mês" value={String(mine.count)} sub="mobilidade + energia solar" />
          )}
        </div>
      ) : (
        (() => {
          const a = ofArea(mine, myComp, area);
          const icon = area === "mobilidade" ? "🛵" : "☀️";
          const name = area === "mobilidade" ? "Mobilidade" : "Energia solar";
          return (
            <div className="mb-6 grid gap-3 sm:grid-cols-3">
              {m.current && a.goal ? (
                <GoalCard title={`${icon} Minha meta · ${name}`} sold={a.cents} goal={a.goal} />
              ) : (
                <Stat label={`${icon} ${name}`} value={brl(a.cents)} sub={a.goal ? `meta ${brl(a.goal)}` : area === "mobilidade" ? "vendas pagas, sem o frete" : "valor fechado"} />
              )}
              <Stat label="Vendas no mês" value={String(a.n)} sub={name.toLowerCase()} />
              <Stat label={`💰 Comissão · ${name}`} value={brl(a.commission)} sub={a.note} />
            </div>
          );
        })()
      )}

      {team && (
        <Card className="p-4 sm:p-6">
          <h2 className="font-display text-base font-bold">
            Equipe · {area === "geral" ? "visão geral" : area === "mobilidade" ? "Mobilidade" : "Energia solar"} · {m.label}
          </h2>
          <p className="mt-1 text-[13px] text-muted">
            Mobilidade pelo vendedor do pedido (pago, sem o frete); Solar pelo responsável do orçamento Fechado. A comissão só
            libera depois do mínimo do mês, que soma as duas áreas.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="rtable w-full text-sm">
              <thead>
                <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                  <th className="py-2 pr-3">Pessoa</th>
                  {area === "geral" ? (
                    <>
                      <th className="py-2 pr-3 text-right">Mobilidade</th>
                      <th className="py-2 pr-3 text-right">Solar</th>
                    </>
                  ) : (
                    <th className="py-2 pr-3 text-right">Vendido</th>
                  )}
                  <th className="py-2 pr-3 text-right">Vendas</th>
                  <th className="py-2 pr-3 text-right">Meta</th>
                  <th className="py-2 pr-3 text-right">Comissão</th>
                  {area === "geral" && <th className="py-2 pr-3 text-right">Salário</th>}
                  {area === "geral" && <th className="py-2 pr-3 text-right">Pagamento</th>}
                  {canEdit && <th className="py-2" />}
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const s = perf.get(p.id) ?? zero;
                  const c = comps.get(p.id) ?? null;
                  const k = commissionOf(s, c);
                  const a = area === "geral" ? null : ofArea(s, c, area);
                  const goal = a ? a.goal ?? 0 : (c?.goal_mob_cents ?? 0) + (c?.goal_sol_cents ?? 0);
                  const sold = a ? a.cents : s.mobCents + s.solCents;
                  return (
                    <tr key={p.id} className="border-t border-line-2">
                      <td data-main="" className="py-2 pr-3">
                        <PersonLink id={p.id} name={p.name} className="font-semibold" />
                        <span className="block text-xs text-muted">{p.role}</span>
                      </td>
                      {a ? (
                        <td data-label="Vendido" className="py-2 pr-3 text-right">{brl(a.cents)}</td>
                      ) : (
                        <>
                          <td data-label="Mobilidade" className="py-2 pr-3 text-right">{brl(s.mobCents)}</td>
                          <td data-label="Solar" className="py-2 pr-3 text-right">{brl(s.solCents)}</td>
                        </>
                      )}
                      <td data-label="Vendas" className="py-2 pr-3 text-right">{a ? a.n : s.count}</td>
                      <td data-label="Meta" className="py-2 pr-3 text-right">
                        {goal ? `${Math.round((sold / goal) * 100)}% de ${brl(goal)}` : "—"}
                      </td>
                      <td data-label="Comissão" className="py-2 pr-3 text-right">
                        {c ? brl(a ? a.commission : k.cents) : "—"}
                        {c && !k.reached && <span className="block text-xs text-muted">{missingText(k)}</span>}
                      </td>
                      {!a && (
                        <td data-label="Salário" className="py-2 pr-3 text-right">{c?.salary_cents != null ? brl(c.salary_cents) : "—"}</td>
                      )}
                      {!a && (
                        <td data-label="Pagamento" className="py-2 pr-3 text-right">
                          {(() => {
                            const paid = payouts.get(p.id);
                            const adj = adjustments.get(p.id) ?? 0;
                            if (paid)
                              return (
                                <span className="text-[12.5px]">
                                  ✅ pago em {fmtDate(paid.paid_at, "")}
                                  <span className="block text-xs text-muted">
                                    {brl(paid.commission_cents + paid.adjustment_cents)}
                                    {paid.adjustment_cents ? ` (ajuste ${brl(paid.adjustment_cents)})` : ""}
                                  </span>
                                </span>
                              );
                            if (!c || m.current || !canEdit)
                              return adj ? <span className="text-xs text-muted">ajuste pendente {brl(adj)}</span> : "—";
                            const total = k.cents + adj;
                            return (
                              <form action={markCommissionPaid.bind(null, p.id, m.ym)}>
                                <ConfirmSubmit
                                  message={`Marcar a comissão de ${p.name} em ${m.label} como paga: ${brl(total)}${adj ? ` (inclui ajuste de ${brl(adj)})` : ""}?`}
                                  className={btn("default", "sm")}
                                >
                                  Marcar pago · {brl(total)}
                                </ConfirmSubmit>
                              </form>
                            );
                          })()}
                        </td>
                      )}
                      {canEdit && (
                        <td className="py-2 text-right">
                          <Link href={`/admin/desempenho/${p.id}`} className={btn("default", "sm")}>Configurar</Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
