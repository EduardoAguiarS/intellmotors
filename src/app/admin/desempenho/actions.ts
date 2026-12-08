"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { parseBRL } from "@/lib/format";
import { commissionOf, monthRange, pctToBp } from "@/lib/commission";
import { loadPerformance } from "@/lib/performance";
import { earlierPayouts, recalcOf } from "@/lib/commission-payouts";

/** Salário, comissão, mínimo e meta de uma pessoa (0069). Só o gestor: "ver a equipe toda" + editar Equipe. */
export async function saveCompensation(userId: string, fd: FormData) {
  const back = (m: string): never => redirect(`/admin/desempenho/${userId}?erro=${encodeURIComponent(m)}`);
  const me = await getStaff();
  if (!me || !can(me, "staff", "team") || !can(me, "staff", "write")) return back("Só o gestor altera metas e comissão.");
  const money = (k: string) => {
    const v = parseBRL(fd.get(k));
    if (v != null && (Number.isNaN(v) || v < 0)) return back("Valores: use números como 2.500,00.");
    return v;
  };
  const mob = pctToBp(String(fd.get("pct_mob") ?? ""));
  const solTyped = pctToBp(String(fd.get("pct_sol") ?? ""));
  if (mob == null || solTyped == null) return back("Comissão: informe o % com até duas casas, entre 0 e 100 (ex.: 2,5).");
  const sol = fd.get("same_pct") === "on" ? mob : solTyped;
  const kind = String(fd.get("min_kind") ?? "none");
  if (!["none", "count", "value"].includes(kind)) return back("Mínimo inválido.");
  let minValue = 0;
  if (kind === "count") {
    const n = Number(fd.get("min_count"));
    if (!Number.isInteger(n) || n < 1) return back("Mínimo de vendas: número inteiro a partir de 1.");
    minValue = n;
  }
  if (kind === "value") {
    const v = money("min_cents");
    if (!v) return back("Mínimo em valor: informe o valor.");
    minValue = v;
  }
  const db = createServiceClient();
  const { error } = await db.from("staff_compensation").upsert({
    user_id: userId,
    salary_cents: money("salary"),
    commission_mob_bp: mob,
    commission_sol_bp: sol,
    min_kind: kind,
    min_value: minValue,
    goal_mob_cents: money("goal_mob"),
    goal_sol_cents: money("goal_sol"),
    updated_at: new Date().toISOString(),
  });
  if (error) return back(error.message);
  await db.from("audit_log").insert({
    actor: me.user_id,
    action: "staff.compensation",
    entity: "staff_compensation",
    entity_id: userId,
    data: { commission_mob_bp: mob, commission_sol_bp: sol, min_kind: kind, min_value: minValue },
  });
  revalidatePath("/admin/desempenho");
  redirect(`/admin/desempenho?ok=${encodeURIComponent("Metas e comissão salvas.")}`);
}

/**
 * Marca a comissão do mês como paga (0076). Leva junto os ajustes de meses já pagos (que ficam acertados).
 * Só o gestor e só depois que o mês terminou.
 */
export async function markCommissionPaid(userId: string, ym: string) {
  const back = (k: "ok" | "erro", m: string): never => redirect(`/admin/desempenho?mes=${ym}&${k}=${encodeURIComponent(m)}`);
  const me = await getStaff();
  if (!me || !can(me, "staff", "team") || !can(me, "staff", "write")) return back("erro", "Só o gestor marca comissão como paga.");
  const m = monthRange(ym);
  if (m.ym !== ym || m.current) return back("erro", "A comissão só é paga depois que o mês termina.");
  const db = createServiceClient();
  const { data: c } = await db.from("staff_compensation").select("*").eq("user_id", userId).maybeSingle();
  if (!c) return back("erro", "Configure a comissão da pessoa antes.");
  const perf = await loadPerformance([userId], m);
  const s = perf.get(userId) ?? { mobCents: 0, solCents: 0, count: 0 };
  const commission = commissionOf(s, c).cents;
  // ajustes: meses já pagos cuja comissão mudou depois; entram agora e o mês antigo fica acertado
  let adjustment = 0;
  for (const r of await earlierPayouts([userId], ym)) {
    const ps = (await loadPerformance([userId], monthRange(r.month))).get(userId);
    const now = recalcOf(r, ps);
    if (now === r.commission_cents) continue;
    adjustment += now - r.commission_cents;
    await db
      .from("commission_payouts")
      .update({ commission_cents: now, mob_cents: ps?.mobCents ?? 0, sol_cents: ps?.solCents ?? 0, sales_count: ps?.count ?? 0 })
      .eq("user_id", userId)
      .eq("month", r.month);
  }
  const { error } = await db.from("commission_payouts").insert({
    user_id: userId,
    month: ym,
    commission_cents: commission,
    adjustment_cents: adjustment,
    mob_cents: s.mobCents,
    sol_cents: s.solCents,
    sales_count: s.count,
    mob_bp: c.commission_mob_bp,
    sol_bp: c.commission_sol_bp,
    min_kind: c.min_kind,
    min_value: c.min_value,
    paid_by: me.user_id,
  });
  if (error) return back("erro", error.code === "23505" ? "Esse mês já está marcado como pago." : error.message);
  await db.from("audit_log").insert({
    actor: me.user_id,
    action: "staff.commission_paid",
    entity: "commission_payouts",
    entity_id: userId,
    data: { month: ym, commission_cents: commission, adjustment_cents: adjustment },
  });
  revalidatePath("/admin/desempenho");
  return back("ok", "Comissão marcada como paga.");
}
