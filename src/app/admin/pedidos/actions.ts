"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { ALLOWED_TRANSITIONS, ORDER_STATUS } from "@/lib/orders";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { staffCanStore } from "@/lib/admin-store";
import { canChangeSeller, sellersOf } from "@/lib/sellers";
import { payLabel, readPayment } from "@/lib/sale-payment";

type OrderStatus = Database["public"]["Enums"]["order_status"];

const pathOf = (id: string) => `/admin/pedidos/${id}`;

function back(id: string, kind: "ok" | "erro", msg: string): never {
  redirect(`${pathOf(id)}?${kind}=${encodeURIComponent(msg)}`);
}

async function guard(orderId: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "orders", "write")) back(orderId, "erro", "Seu cargo não pode alterar pedidos.");
  // multiloja: as ações abaixo usam a chave de serviço (passam por cima do RLS), então a loja é conferida aqui
  if (!(await staffCanStore(staff.user_id, "orders", orderId)))
    redirect(`/admin/pedidos?erro=${encodeURIComponent("Este pedido é de uma loja que você não acessa.")}`);
  return staff;
}

function refresh(orderId: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(`/pedido/${orderId}`);
}

/** "Combinar com o vendedor": o operador confirma que recebeu (maquininha, transferência, financiamento…). */
export async function confirmManualPayment(orderId: string, fd: FormData) {
  const staff = await guard(orderId);
  const note = String(fd.get("note") ?? "").trim();
  const db = createServiceClient();

  const { data: order } = await db.from("orders").select("id, number, status, payment_method").eq("id", orderId).maybeSingle();
  if (!order) back(orderId, "erro", "Pedido não encontrado.");
  if (order.status !== "awaiting_payment") back(orderId, "erro", "Este pedido não está aguardando pagamento.");
  if (order.payment_method !== "seller_direct")
    back(orderId, "erro", "Pagamentos pelo Mercado Pago são confirmados automaticamente. Confira no painel do Mercado Pago.");

  await db
    .from("payments")
    .update({ status: "approved", confirmed_by: staff.user_id, provider_data: { manual: true, note: note || null } })
    .eq("order_id", orderId)
    .eq("method", "seller_direct");
  const { error } = await db.rpc("mark_order_paid", { p_order: orderId });
  if (error) back(orderId, "erro", `Erro ao confirmar: ${error.message}`);
  if (note) await db.from("orders").update({ note: `Pagamento: ${note}` }).eq("id", orderId);

  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "order.manual_payment",
    entity: "orders",
    entity_id: orderId,
    data: { number: order.number, note: note || null },
  });
  refresh(orderId);
  back(orderId, "ok", "Pagamento confirmado. O estoque foi baixado.");
}

/**
 * Pergunta agora ao Mercado Pago como está o pagamento deste pedido (mesma verificação que roda
 * sozinha a cada 5 min). Útil quando o cliente diz "já paguei" e o pedido ainda está aguardando.
 * Chama a Edge Function mp-reconcile com a sessão do operador; ela confere a permissão de novo.
 */
export async function checkMercadoPago(orderId: string) {
  await guard(orderId);
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("mp-reconcile", { body: { order_id: orderId } });
  if (error) {
    console.error("mp-reconcile", error);
    back(orderId, "erro", "Não foi possível consultar o Mercado Pago agora. Tente de novo em instantes.");
  }

  const r = data as { checked?: number; paid?: number; after_expiry?: number; amount_mismatch?: number; errors?: number } | null;
  refresh(orderId);
  if (!r?.checked) back(orderId, "ok", "Não há pagamento em aberto no Mercado Pago para este pedido (o cliente ainda não gerou o Pix ou não tentou o cartão).");
  if (r.paid) back(orderId, "ok", "Pagamento encontrado no Mercado Pago. Pedido confirmado e estoque baixado.");
  if (r.amount_mismatch) back(orderId, "erro", "O Mercado Pago aprovou um valor menor que o total. Confira no histórico do pedido.");
  if (r.after_expiry) back(orderId, "erro", "O pagamento caiu depois que o pedido expirou. Veja o histórico e decida: estornar ou refazer o pedido.");
  if (r.errors) back(orderId, "erro", "O Mercado Pago não respondeu. Tente de novo em instantes.");
  back(orderId, "ok", "Conferido: o Mercado Pago ainda não recebeu este pagamento.");
}

export async function advanceStatus(orderId: string, to: string) {
  const staff = await guard(orderId);
  const db = createServiceClient();
  const { data: order } = await db.from("orders").select("id, number, status").eq("id", orderId).maybeSingle();
  if (!order) back(orderId, "erro", "Pedido não encontrado.");
  if (!(ALLOWED_TRANSITIONS[order.status] ?? []).includes(to))
    back(orderId, "erro", "Esse passo não é permitido agora. Atualize a página.");

  // `to` já foi conferido contra ALLOWED_TRANSITIONS acima, então é um status válido
  const { error } = await db.from("orders").update({ status: to as OrderStatus }).eq("id", orderId).eq("status", order.status);
  if (error) back(orderId, "erro", error.message);

  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "order.status",
    entity: "orders",
    entity_id: orderId,
    data: { number: order.number, from: order.status, to },
  });
  refresh(orderId);
  back(orderId, "ok", `Pedido marcado como “${ORDER_STATUS[to]?.label ?? to}”.`);
}

export async function cancelOrder(orderId: string, fd: FormData) {
  const staff = await guard(orderId);
  const reason = String(fd.get("reason") ?? "").trim();
  const db = createServiceClient();

  const { data: order } = await db.from("orders").select("number, status, payment_method").eq("id", orderId).maybeSingle();
  if (!order) back(orderId, "erro", "Pedido não encontrado.");

  const { data: result, error } = await db.rpc("cancel_order", { p_order: orderId, p_actor: staff.user_id, p_reason: reason || undefined });
  if (error) back(orderId, "erro", `Erro ao cancelar: ${error.message}`);
  if (result === "noop") back(orderId, "erro", "Este pedido já está finalizado e não pode ser cancelado.");

  const wasPaid = result === "restocked";
  const needsRefund = wasPaid && order.payment_method !== "seller_direct";
  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "order.cancel",
    entity: "orders",
    entity_id: orderId,
    data: { number: order.number, previous_status: order.status, result, reason: reason || null, refund_needed: needsRefund },
  });
  refresh(orderId);
  back(
    orderId,
    "ok",
    wasPaid
      ? `Pedido cancelado e itens devolvidos ao estoque.${needsRefund ? " Faça o estorno no painel do Mercado Pago." : " Combine a devolução do valor com o cliente."}`
      : "Pedido cancelado e reserva liberada."
  );
}

/**
 * Atribui ou troca o vendedor da venda (0066, decisões de 05/12/2026). Comissão e meta seguem o vendedor.
 * Gestor: qualquer venda. "Trocar o vendedor": só venda manual em andamento. O banco só aceita a troca vinda do servidor.
 */
export async function setOrderSeller(orderId: string, fd: FormData) {
  const staff = await guard(orderId);
  const sellerId = String(fd.get("seller_id") ?? "").trim();
  if (!sellerId) back(orderId, "erro", "Escolha o vendedor.");
  const db = createServiceClient();
  const { data: o } = await db.from("orders").select("store_id, channel, status, seller_id").eq("id", orderId).maybeSingle();
  if (!o) back(orderId, "erro", "Pedido não encontrado.");
  if (!canChangeSeller(staff, o))
    back(
      orderId,
      "erro",
      o.channel === "manual"
        ? "Venda já entregue ou cancelada: só o gestor troca o vendedor."
        : "Compra feita no site: só o gestor atribui o vendedor."
    );
  if (o.seller_id === sellerId) back(orderId, "ok", "Nada mudou.");
  const sellers = await sellersOf(o.store_id);
  const to = sellers.find((s) => s.user_id === sellerId);
  if (!to) back(orderId, "erro", "Escolha alguém da equipe desta loja.");
  const from = sellers.find((s) => s.user_id === o.seller_id);
  const { error } = await db.from("orders").update({ seller_id: sellerId }).eq("id", orderId);
  if (error) back(orderId, "erro", error.message);
  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "order.seller",
    entity: "orders",
    entity_id: orderId,
    data: { to: to.name, note: from ? `antes: ${from.name}` : undefined, from_id: o.seller_id, to_id: sellerId },
  });
  refresh(orderId);
  back(orderId, "ok", o.seller_id ? `Vendedor trocado para ${to.name}.` : `Vendedor atribuído: ${to.name}.`);
}

/** Forma de pagamento da venda fora do site (0070, 07/12/2026): sai no recibo. */
export async function setOrderPayment(orderId: string, fd: FormData) {
  const staff = await guard(orderId);
  if (!can(staff, "orders", "write")) back(orderId, "erro", "Seu cargo não pode alterar pedidos.");
  const p = readPayment(String(fd.get("paid_with") ?? ""), String(fd.get("installments") ?? ""));
  if ("error" in p) back(orderId, "erro", p.error);
  const db = createServiceClient();
  const { error } = await db.from("orders").update({ paid_with: p.paidWith, paid_installments: p.installments }).eq("id", orderId);
  if (error) back(orderId, "erro", error.message);
  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "order.payment",
    entity: "orders",
    entity_id: orderId,
    data: { to: payLabel(p.paidWith, p.installments) },
  });
  refresh(orderId);
  back(orderId, "ok", "Forma de pagamento salva.");
}

/** Número da nota fiscal emitida pelo escritório (0074): sai no recibo. Vazio apaga. */
export async function setOrderInvoice(orderId: string, fd: FormData) {
  const staff = await guard(orderId);
  if (!can(staff, "orders", "write")) back(orderId, "erro", "Seu cargo não pode alterar pedidos.");
  const n = String(fd.get("invoice_number") ?? "").trim().slice(0, 60);
  const db = createServiceClient();
  const { error } = await db.from("orders").update({ invoice_number: n || null }).eq("id", orderId);
  if (error) back(orderId, "erro", error.message);
  await db.from("audit_log").insert({ actor: staff.user_id, action: "order.invoice", entity: "orders", entity_id: orderId, data: { to: n ? `NF ${n}` : "apagada" } });
  refresh(orderId);
  back(orderId, "ok", n ? `Nota fiscal nº ${n} registrada.` : "Número da nota apagado.");
}
