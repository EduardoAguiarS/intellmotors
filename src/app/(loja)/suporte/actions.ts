"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { isValidPhone } from "@/lib/validators";
import { MAX_TICKET_PHOTOS, TICKET_TYPE, readMessagePhotos, supportPhotoPrefix, type TicketType } from "@/lib/support";
import { getSiteStore } from "@/lib/site-store";

export type TicketInput = {
  type: string;
  orderId: string | null;
  description: string;
  name: string;
  whatsapp: string;
  email: string;
  attachments: string[];
  website?: string; // campo-isca contra robôs (fica escondido; pessoas não preenchem)
};

/**
 * Abre um chamado. Quem está logado fica ligado à conta (e pode anexar fotos, que vão para
 * support/<id-do-usuário>/…); quem não está informa nome e WhatsApp.
 * Grava com a chave de serviço depois de validar tudo aqui (para devolver o número do chamado).
 */
export async function createTicket(input: TicketInput): Promise<{ ok: true; number: number } | { ok: false; error: string }> {
  if (input.website) return { ok: false, error: "Não foi possível enviar." };

  const type = (Object.keys(TICKET_TYPE) as TicketType[]).find((t) => t === input.type);
  if (!type) return { ok: false, error: "Escolha o assunto do chamado." };
  const description = input.description.trim();
  if (description.length < 10) return { ok: false, error: "Conte um pouco mais sobre o que aconteceu (pelo menos uma frase)." };
  if (description.length > 3000) return { ok: false, error: "A descrição ficou longa demais. Resuma em até 3.000 caracteres." };

  const user = await getUser();
  const sb = createServiceClient();
  const name = input.name.trim().slice(0, 120);
  const whatsapp = input.whatsapp.replace(/\D/g, "");
  const email = input.email.trim().slice(0, 200) || user?.email || null;

  if (!name) return { ok: false, error: "Informe seu nome." };
  if (!isValidPhone(whatsapp)) return { ok: false, error: "Informe um WhatsApp válido com DDD, para a gente responder." };

  // fotos: só de quem está logado e só da pasta da própria conta
  let attachments: string[] = [];
  if (input.attachments.length) {
    if (!user) return { ok: false, error: "Entre na sua conta para anexar fotos." };
    attachments = input.attachments
      .filter((p) => p.startsWith(`${user.id}/`) && !p.includes(".."))
      .slice(0, MAX_TICKET_PHOTOS);
  }

  // pedido: precisa ser do próprio cliente
  let orderId: string | null = null;
  let storeId: string | null = null;
  if (input.orderId) {
    if (!user) return { ok: false, error: "Entre na sua conta para escolher um pedido." };
    const { data: o } = await sb.from("orders").select("id, store_id").eq("id", input.orderId).eq("user_id", user.id).maybeSingle();
    if (!o) return { ok: false, error: "Pedido não encontrado na sua conta." };
    orderId = o.id;
    storeId = o.store_id; // multiloja: chamado sobre um pedido vai para a loja do pedido
  }
  // sem pedido: vai para a loja que o site está mostrando (multiloja, 4c)
  if (!storeId) storeId = (await getSiteStore())?.id ?? null;

  const { data, error } = await sb
    .from("support_tickets")
    .insert({
      user_id: user?.id ?? null,
      name,
      whatsapp,
      email,
      type,
      order_id: orderId,
      description,
      attachments,
      ...(storeId ? { store_id: storeId } : {}),
    })
    .select("number")
    .single();
  if (error || !data) {
    // o cliente vê a mensagem amigável; o motivo real fica no log do servidor (terminal / Vercel)
    console.error("createTicket: falha ao gravar o chamado", error);
    return { ok: false, error: "Não foi possível abrir o chamado agora. Tente de novo ou chame no WhatsApp." };
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/suporte");
  return { ok: true, number: data.number };
}

/**
 * Cliente responde na conversa do chamado (só o dono, logado).
 * Responder um chamado resolvido reabre o chamado. A equipe vê "Nova mensagem" no painel.
 */
export async function replyAsCustomer(ticketId: string, fd: FormData) {
  const path = `/suporte/${ticketId}`;
  const user = await getUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(path)}`);
  const body = String(fd.get("body") ?? "").trim();
  const attachments = readMessagePhotos(fd, supportPhotoPrefix(user.id, ticketId));
  if (!body && !attachments.length) redirect(`${path}?erro=${encodeURIComponent("Escreva a mensagem ou anexe uma foto.")}`);
  if (body.length > 4000) redirect(`${path}?erro=${encodeURIComponent("A mensagem ficou longa demais.")}`);

  const supabase = await createClient();
  const { data: t } = await supabase
    .from("support_tickets")
    .select("id, status, awaiting_since")
    .eq("id", ticketId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!t) redirect("/suporte");

  const { error } = await supabase
    .from("support_messages")
    .insert({ ticket_id: t.id, author: "customer", author_id: user.id, body, attachments });
  if (error) redirect(`${path}?erro=${encodeURIComponent("Não foi possível enviar. Tente de novo.")}`);

  await createServiceClient()
    .from("support_tickets")
    .update({
      staff_unread: true,
      customer_unread: false,
      last_message_at: new Date().toISOString(),
      // prazo de 24 h: começa agora, a não ser que já estivesse correndo (não estica o prazo)
      awaiting_since: t.status !== "resolved" && t.awaiting_since ? t.awaiting_since : new Date().toISOString(),
      ...(t.status === "resolved" ? { status: "open" as const, resolved_at: null } : {}),
    })
    .eq("id", t.id);

  revalidatePath("/admin", "layout");
  revalidatePath(path);
  redirect(`${path}?ok=1#fim`);
}
