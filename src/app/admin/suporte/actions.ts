"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { TicketStatus } from "@/lib/support";

function back(id: string, key: "ok" | "erro", msg: string): never {
  redirect(`/admin/suporte/${id}?${key}=${encodeURIComponent(msg)}`);
}

async function guard(id: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "support", "write")) back(id, "erro", "Seu cargo não pode alterar chamados.");
  return staff;
}

function refresh(id: string) {
  revalidatePath("/admin", "layout"); // contador do menu
  revalidatePath(`/admin/suporte/${id}`);
  revalidatePath("/suporte");
}

/** Muda o status. "Em atendimento" também assume o chamado para quem clicou, se ninguém assumiu. */
export async function setTicketStatus(id: string, status: TicketStatus) {
  const staff = await guard(id);
  const supabase = await createClient();
  const { data: t } = await supabase.from("support_tickets").select("assigned_to").eq("id", id).maybeSingle();
  if (!t) back(id, "erro", "Chamado não encontrado.");

  const { error } = await supabase
    .from("support_tickets")
    .update({
      status,
      resolved_at: status === "resolved" ? new Date().toISOString() : null,
      ...(status === "in_progress" && !t.assigned_to ? { assigned_to: staff.user_id } : {}),
    })
    .eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  const label = status === "resolved" ? "Chamado resolvido." : status === "in_progress" ? "Chamado em atendimento." : "Chamado reaberto.";
  back(id, "ok", label);
}

/** Assume o chamado (o nome aparece na fila). */
export async function assignToMe(id: string) {
  const staff = await guard(id);
  const supabase = await createClient();
  const { error } = await supabase.from("support_tickets").update({ assigned_to: staff.user_id }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Chamado assumido por você.");
}

/** Anotação interna (o cliente não vê): diagnóstico, peça encomendada, combinado com o cliente… */
export async function saveTicketNote(id: string, fd: FormData) {
  await guard(id);
  const note = String(fd.get("admin_note") ?? "").trim().slice(0, 4000) || null;
  const supabase = await createClient();
  const { error } = await supabase.from("support_tickets").update({ admin_note: note }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Anotação salva.");
}
