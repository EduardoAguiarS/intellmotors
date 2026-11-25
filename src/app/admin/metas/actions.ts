"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { parseBRL } from "@/lib/format";

function go(key: "ok" | "erro", msg: string): never {
  redirect(`/admin/metas?${key}=${encodeURIComponent(msg)}`);
}

/** Salva a meta mensal de cada loja (0065). Campo em branco = sem meta. */
export async function saveGoals(fd: FormData) {
  const staff = await getStaff();
  if (!staff || !can(staff, "stores", "write")) go("erro", "Seu cargo não pode alterar as metas.");
  const scope = await getStoreScope(staff.user_id);
  const rows = new Map<string, { mobilidade_cents: number | null; solar_cents: number | null }>();
  for (const [k, v] of fd.entries()) {
    const m = /^(mob|sol)_([0-9a-f-]{36})$/.exec(k);
    if (!m) continue;
    if (!canSeeStore(scope, m[2])) go("erro", "Você não tem acesso a uma das lojas.");
    const cents = parseBRL(v);
    if (cents != null && (Number.isNaN(cents) || cents < 0)) go("erro", "Metas: use números como 50.000,00.");
    const r = rows.get(m[2]) ?? { mobilidade_cents: null, solar_cents: null };
    if (m[1] === "mob") r.mobilidade_cents = cents;
    else r.solar_cents = cents;
    rows.set(m[2], r);
  }
  if (!rows.size) go("erro", "Nenhuma loja para salvar.");
  const { error } = await createServiceClient()
    .from("store_goals")
    .upsert([...rows.entries()].map(([store_id, r]) => ({ store_id, ...r, updated_by: staff.user_id, updated_at: new Date().toISOString() })), { onConflict: "store_id" });
  if (error) go("erro", error.message);
  revalidatePath("/admin", "layout");
  go("ok", "Metas salvas.");
}
