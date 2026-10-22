// mp-webhook: notificações do Mercado Pago (tópico "order").
// Publicar com --no-verify-jwt (o Mercado Pago não manda JWT do Supabase).
// Segurança em camadas: 1) assinatura x-signature (MP_WEBHOOK_SECRET);
// 2) nunca confia no corpo da notificação: consulta a order na API do Mercado Pago;
// 3) confere valor pago × total do pedido; 4) idempotente (payment_events + mark_order_paid).
import { adminClient, mapStatus, mpFetch, providerData, type MpOrder } from "../_shared/mp.ts";

const ok = (msg = "ok") => new Response(msg, { status: 200 });

async function hmacHex(secret: string, message: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Manifest do Mercado Pago: id:{data.id minúsculo};request-id:{x-request-id};ts:{ts}; */
async function validSignature(headers: Headers, dataId: string, secret: string) {
  const parts = Object.fromEntries(
    (headers.get("x-signature") ?? "").split(",").map((p) => p.split("=").map((s) => s.trim()) as [string, string])
  );
  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) return false;
  const requestId = headers.get("x-request-id");
  let manifest = `id:${dataId.toLowerCase()};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${ts};`;
  return safeEqual(await hmacHex(secret, manifest), v1);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok("ignored");
  const url = new URL(req.url);
  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const data = (body as { data?: { id?: string } }).data;
  const dataId = url.searchParams.get("data.id") ?? data?.id;
  const type = url.searchParams.get("type") ?? (body as { type?: string }).type;
  if (!dataId || type !== "order") return ok("ignored");

  const secret = Deno.env.get("MP_WEBHOOK_SECRET");
  if (secret) {
    if (!(await validSignature(req.headers, String(dataId), secret))) {
      console.warn("assinatura inválida", dataId);
      return new Response("invalid signature", { status: 401 });
    }
  } else {
    console.warn("MP_WEBHOOK_SECRET não configurado: assinatura não verificada (a order ainda é consultada na API)");
  }

  const db = adminClient();

  // idempotência: cada notificação é gravada uma vez
  const eventId = String((body as { id?: string | number }).id ?? req.headers.get("x-request-id") ?? `${dataId}:${Date.now()}`);
  const { error: dup } = await db.from("payment_events").insert({ provider_event_id: eventId, payload: body });
  if (dup?.code === "23505") return ok("duplicate");

  // a verdade vem da API, não do corpo da notificação
  const res = await mpFetch(`/v1/orders/${dataId}`);
  if (!res.ok) {
    console.error("GET order falhou", res.status, await res.text());
    return new Response("retry", { status: 500 }); // o Mercado Pago tenta de novo
  }
  const mp = (await res.json()) as MpOrder;
  if (!mp.external_reference) return ok("no reference");

  const { data: order } = await db
    .from("orders")
    .select("id, number, status, total_cents")
    .eq("id", mp.external_reference)
    .maybeSingle();
  if (!order) return ok("order not found");

  const status = mapStatus(mp.status);

  // atualiza (ou cria) a linha do pagamento
  const { data: payment } = await db.from("payments").select("id").eq("provider_payment_id", mp.id).maybeSingle();
  const pm = mp.transactions?.payments?.[0]?.payment_method;
  if (payment) {
    await db.from("payments").update({ status, provider_data: providerData(mp) }).eq("id", payment.id);
    await db.from("payment_events").update({ payment_id: payment.id }).eq("provider_event_id", eventId);
  } else {
    await db.from("payments").insert({
      order_id: order.id,
      method: pm?.type === "bank_transfer" ? "mercadopago_pix" : "mercadopago_card",
      status,
      amount_cents: order.total_cents,
      installments: pm?.installments ?? 1,
      provider_payment_id: mp.id,
      provider_data: providerData(mp),
    });
  }

  if (status === "approved") {
    const paid = Math.round(Number(mp.total_paid_amount ?? mp.total_amount ?? 0) * 100);
    if (paid < order.total_cents) {
      await db.from("audit_log").insert({
        action: "payment.amount_mismatch",
        entity: "orders",
        entity_id: order.id,
        data: { mp_order: mp.id, paid_cents: paid, total_cents: order.total_cents },
      });
      return ok("amount mismatch logged");
    }
    if (order.status === "awaiting_payment") {
      await db.rpc("mark_order_paid", { p_order: order.id });
    } else if (order.status === "expired" || order.status === "cancelled") {
      // pagou depois que a reserva caiu: o admin precisa ver (estornar ou repor manualmente)
      await db.from("audit_log").insert({
        action: "payment.after_expiry",
        entity: "orders",
        entity_id: order.id,
        data: { mp_order: mp.id, order_number: order.number, order_status: order.status },
      });
    }
  }

  return ok();
});
