"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { ALLOWED_TRANSITIONS, ORDER_STATUS } from "@/lib/orders";
import { createServiceClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type OrderStatus = Database["public"]["Enums"]["order_status"];

const pathOf = (id: string) => `/admin/pedidos/${id}`;

function back(id: string, kind: "ok" | "erro", msg: string): never {
  redirect(`${pathOf(id)}?${kind}=${encodeURIComponent(msg)}`);
}

async function guard(orderId: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "orders", "write")) back(orderId, "erro", "Seu cargo não pode alterar pedidos.");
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
