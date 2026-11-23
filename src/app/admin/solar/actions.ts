"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { staffCanStore } from "@/lib/admin-store";
import { SOLAR_STATUS, type SolarQuoteStatus } from "@/lib/solar";

function back(id: string, key: "ok" | "erro", msg: string): never {
  redirect(`/admin/solar/${id}?${key}=${encodeURIComponent(msg)}`);
}

async function guard(id: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "solar", "write")) back(id, "erro", "Seu cargo não pode alterar pedidos de energia solar.");
  // multiloja: só pedidos das lojas da pessoa
  if (!(await staffCanStore(staff.user_id, "solar_quotes", id)))
    redirect(`/admin/solar?erro=${encodeURIComponent("Este pedido é de uma loja que você não acessa.")}`);
  return staff;
}

function refresh(id: string) {
  revalidatePath("/admin", "layout");
  revalidatePath("/admin/solar");
  revalidatePath(`/admin/solar/${id}`);
}

/** Muda o status. Sair de "Novo" assume o pedido para quem clicou, se ninguém assumiu. */
export async function setSolarStatus(id: string, status: SolarQuoteStatus) {
  const staff = await guard(id);
  if (!(status in SOLAR_STATUS)) back(id, "erro", "Status inválido.");
  const supabase = await createClient();
  const { data: q } = await supabase.from("solar_quotes").select("handled_by").eq("id", id).maybeSingle();
  if (!q) back(id, "erro", "Pedido não encontrado.");
  const { error } = await supabase
    .from("solar_quotes")
    .update({ status, ...(status !== "new" && !q.handled_by ? { handled_by: staff.user_id } : {}) })
    .eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", `Status: ${SOLAR_STATUS[status].label}.`);
}

/** Assume o pedido (o nome aparece na lista). */
export async function assignSolar(id: string) {
  const staff = await guard(id);
  const supabase = await createClient();
  const { error } = await supabase.from("solar_quotes").update({ handled_by: staff.user_id }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Pedido assumido por você.");
}

/** Anotação interna (o cliente não vê). */
export async function saveSolarNote(id: string, fd: FormData) {
  await guard(id);
  const note = String(fd.get("admin_note") ?? "").trim().slice(0, 4000);
  const supabase = await createClient();
  const { error } = await supabase.from("solar_quotes").update({ admin_note: note || null }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Anotação salva.");
}
