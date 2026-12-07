import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { bpToPct, commissionOf, monthRange, shiftMonth, type Comp } from "@/lib/commission";
import { loadPerformance } from "@/lib/performance";
import { Card, Flash, PageHeader, btn } from "@/components/admin/ui";
import { GoalCard } from "@/components/admin/goal-card";
import { PersonLink } from "@/components/admin/person-link";

export const metadata = { title: "Desempenho" };

type CompRow = Comp & { user_id: string; salary_cents: number | null; goal_mob_cents: number | null; goal_sol_cents: number | null };
type Calc = ReturnType<typeof commissionOf>;

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
      <p className="text-[13px] text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function commissionText(k: Calc, c: Comp | null) {
  if (!c || (c.commission_mob_bp === 0 && c.commission_sol_bp === 0)) return "sem comissão cadastrada";
  if (k.reached) return `${bpToPct(c.commission_mob_bp)}% mobilidade · ${bpToPct(c.commission_sol_bp)}% solar`;
  return k.missing?.kind === "count"
    ? `faltam ${k.missing.value} venda(s) para liberar ${brl(k.potential)}`
    : `faltam ${brl(k.missing?.value ?? 0)} em vendas para liberar ${brl(k.potential)}`;
}

/**
 * Desempenho (0069): vendas do mês, meta pessoal e comissão. Cada pessoa vê só o dela; quem tem
 * "ver metas, vendas, salário e comissão da equipe" vê a tabela de todos (decisões de 05/12/2026).
 */
export default async function DesempenhoPage({ searchParams }: { searchParams: Promise<{ mes?: string; ok?: string; erro?: string }> }) {
  const me = await getStaff();
  if (!me) redirect("/admin/entrar");
  const { mes, ok, erro } = await searchParams;
  const m = monthRange(mes);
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
  type P = { user_id: string; display_name: string | null; role: { name: string } | { name: string }[] | null };
  const people = ((staffRows ?? []) as unknown as P[])
    .map((p) => ({ id: p.user_id, name: p.display_name?.trim() || "Sem nome", role: (Array.isArray(p.role) ? p.role[0] : p.role)?.name ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const comps = new Map(((compRows ?? []) as unknown as CompRow[]).map((c) => [c.user_id, c]));
  const zero = { mobCents: 0, solCents: 0, count: 0 };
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
            <Link href={`/admin/desempenho?mes=${shiftMonth(m.ym, -1)}`} className={btn("default", "sm")}>← Mês anterior</Link>
            {!m.current && <Link href={`/admin/desempenho?mes=${shiftMonth(m.ym, 1)}`} className={btn("default", "sm")}>Próximo mês →</Link>}
          </div>
        }
      />
      <Flash ok={ok} erro={erro} />

      <h2 className="mb-3 font-display text-base font-bold">Meu mês</h2>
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

      {team && (
        <Card className="p-4 sm:p-6">
          <h2 className="font-display text-base font-bold">Equipe · {m.label}</h2>
          <p className="mt-1 text-[13px] text-muted">
            Vendas de cada pessoa: Mobilidade pelo vendedor do pedido (pago, sem o frete); Solar pelo responsável do
            orçamento Fechado. A comissão só libera depois do mínimo do mês.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="rtable w-full text-sm">
              <thead>
                <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                  <th className="py-2 pr-3">Pessoa</th>
                  <th className="py-2 pr-3 text-right">Mobilidade</th>
                  <th className="py-2 pr-3 text-right">Solar</th>
                  <th className="py-2 pr-3 text-right">Vendas</th>
                  <th className="py-2 pr-3 text-right">Meta</th>
                  <th className="py-2 pr-3 text-right">Comissão</th>
                  <th className="py-2 pr-3 text-right">Salário</th>
                  {canEdit && <th className="py-2" />}
                </tr>
              </thead>
              <tbody>
                {people.map((p) => {
                  const s = perf.get(p.id) ?? zero;
                  const c = comps.get(p.id) ?? null;
                  const k = commissionOf(s, c);
                  const goal = (c?.goal_mob_cents ?? 0) + (c?.goal_sol_cents ?? 0);
                  return (
                    <tr key={p.id} className="border-t border-line-2">
                      <td data-main="" className="py-2 pr-3">
                        <PersonLink id={p.id} name={p.name} className="font-semibold" />
                        <span className="block text-xs text-muted">{p.role}</span>
                      </td>
                      <td data-label="Mobilidade" className="py-2 pr-3 text-right">{brl(s.mobCents)}</td>
                      <td data-label="Solar" className="py-2 pr-3 text-right">{brl(s.solCents)}</td>
                      <td data-label="Vendas" className="py-2 pr-3 text-right">{s.count}</td>
                      <td data-label="Meta" className="py-2 pr-3 text-right">
                        {goal ? `${Math.round(((s.mobCents + s.solCents) / goal) * 100)}% de ${brl(goal)}` : "—"}
                      </td>
                      <td data-label="Comissão" className="py-2 pr-3 text-right">
                        {c ? brl(k.cents) : "—"}
                        {c && !k.reached && <span className="block text-xs text-muted">{commissionText(k, c)}</span>}
                      </td>
                      <td data-label="Salário" className="py-2 pr-3 text-right">{c?.salary_cents != null ? brl(c.salary_cents) : "—"}</td>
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
