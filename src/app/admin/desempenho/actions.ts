"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { parseBRL } from "@/lib/format";
import { pctToBp } from "@/lib/commission";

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
