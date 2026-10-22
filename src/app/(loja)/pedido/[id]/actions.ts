"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { restoreCartItems } from "@/lib/cart";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/** Status atual do pedido (RLS: só o dono enxerga). Usado para a página se atualizar quando o pagamento cai. */
export async function getOrderStatus(orderId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("orders").select("status").eq("id", orderId).maybeSingle();
  return data?.status ?? null;
}

/**
 * Cliente quer outra forma de pagamento (ou mudar algo do pedido) antes de pagar:
 * desfaz o pedido (libera a reserva e o cupom), devolve os itens ao carrinho e volta ao checkout.
 * Se veio de uma liberação de venda, o link volta a valer.
 */
export async function changePaymentMethod(orderId: string) {
  const user = await getUser();
  if (!user) redirect(`/entrar?next=/pedido/${orderId}`);
  const db = createServiceClient();

  const { data } = await db
    .from("orders")
    .select("id, number, user_id, status, release_token_id, items:order_items(variant_id, quantity), payments(status)")
    .eq("id", orderId)
    .maybeSingle();
  const o = data as unknown as {
    id: string; number: number; user_id: string | null; status: string; release_token_id: string | null;
    items: { variant_id: string; quantity: number }[]; payments: { status: string }[];
  } | null;
  if (!o || o.user_id !== user.id || o.status !== "awaiting_payment" || o.payments.some((p) => p.status === "approved")) {
    redirect(`/pedido/${orderId}`);
  }

  await db.rpc("cancel_order", { p_order: o.id, p_actor: user.id, p_reason: "cliente voltou para trocar a forma de pagamento" });
  await restoreCartItems(user.id, o.items);

  // liberação de venda: devolve o link para continuar valendo
  let token: string | null = null;
  if (o.release_token_id) {
    const { data: t } = await db
      .from("sale_release_tokens")
      .update({ used_at: null })
      .eq("id", o.release_token_id)
      .gt("expires_at", new Date().toISOString())
      .select("token, request_id")
      .maybeSingle();
    if (t) {
      await db.from("sale_release_requests").update({ status: "released" }).eq("id", t.request_id);
      token = t.token;
    }
  }

  await db.from("audit_log").insert({
    actor: user.id,
    action: "order.customer_change_payment",
    entity: "orders",
    entity_id: o.id,
    data: { number: o.number },
  });
  revalidatePath("/", "layout");
  redirect(token ? `/checkout?liberacao=${token}` : "/checkout");
}
