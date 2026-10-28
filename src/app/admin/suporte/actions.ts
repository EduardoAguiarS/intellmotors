"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readMessagePhotos, supportPhotoPrefix, type TicketStatus } from "@/lib/support";
import { staffCanStore } from "@/lib/admin-store";

function back(id: string, key: "ok" | "erro", msg: string): never {
  redirect(`/admin/suporte/${id}?${key}=${encodeURIComponent(msg)}`);
}

async function guard(id: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "support", "write")) back(id, "erro", "Seu cargo não pode alterar chamados.");
  // multiloja: só chamados das lojas da pessoa (o banco deixa ela mexer nos próprios, como cliente)
  if (!(await staffCanStore(staff.user_id, "support_tickets", id)))
    redirect(`/admin/suporte?erro=${encodeURIComponent("Este chamado é de uma loja que você não acessa.")}`);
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
      // prazo: resolvido para de contar; reaberto volta a contar 24 h a partir de agora
      ...(status === "resolved" ? { awaiting_since: null } : {}),
      ...(status === "open" ? { awaiting_since: new Date().toISOString() } : {}),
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

/**
 * Resposta da equipe na conversa do chamado. O cliente vê em /suporte/<chamado>.
 * Abre o chamado em atendimento (se estava aberto) e volta com ?avisar=1 para mostrar o botão
 * "Avisar no WhatsApp" (até os e-mails da loja existirem, é o jeito de o cliente saber).
 */
export async function replyAsStaff(id: string, fd: FormData) {
  const staff = await guard(id);
  const body = String(fd.get("body") ?? "").trim();
  const attachments = readMessagePhotos(fd, supportPhotoPrefix(staff.user_id, id));
  if (!body && !attachments.length) back(id, "erro", "Escreva a resposta ou anexe uma foto.");
  if (body.length > 4000) back(id, "erro", "A resposta ficou longa demais (máximo 4.000 caracteres).");

  const supabase = await createClient();
  const { data: t } = await supabase.from("support_tickets").select("status, assigned_to").eq("id", id).maybeSingle();
  if (!t) back(id, "erro", "Chamado não encontrado.");

  const { error } = await supabase
    .from("support_messages")
    .insert({ ticket_id: id, author: "staff", author_id: staff.user_id, body, attachments });
  if (error) back(id, "erro", error.message);

  await supabase
    .from("support_tickets")
    .update({
      customer_unread: true,
      staff_unread: false,
      last_message_at: new Date().toISOString(),
      awaiting_since: null, // respondeu: o prazo de 24 h foi cumprido
      ...(t.status === "open" ? { status: "in_progress" as const } : {}),
      ...(!t.assigned_to ? { assigned_to: staff.user_id } : {}),
    })
    .eq("id", id);

  refresh(id);
  redirect(`/admin/suporte/${id}?ok=${encodeURIComponent("Resposta enviada.")}&avisar=1#conversa`);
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
