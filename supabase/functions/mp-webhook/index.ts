// mp-webhook: notificações do Mercado Pago (tópico "order").
// Publicar com --no-verify-jwt (o Mercado Pago não manda JWT do Supabase).
// Segurança em camadas: 1) assinatura x-signature (MP_WEBHOOK_SECRET);
// 2) nunca confia no corpo da notificação: consulta a order na API do Mercado Pago;
// 3) confere valor pago × total do pedido; 4) idempotente (payment_events + mark_order_paid).
// A regra de "aplicar a order no banco" fica em _shared/mp.ts (syncMpOrder), a mesma usada
// pela reconciliação (mp-reconcile), que pergunta ao Mercado Pago quando este aviso não chega.
import { adminClient, mpFetch, safeEqual, syncMpOrder, type MpOrder } from "../_shared/mp.ts";

const ok = (msg = "ok") => new Response(msg, { status: 200 });

async function hmacHex(secret: string, message: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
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
    // produção (08/12/2026): sem a chave da assinatura, recusa. Só o modo de teste aceita sem assinatura.
    if (Deno.env.get("MP_TEST_MODE") !== "true") return new Response("webhook secret not configured", { status: 401 });
    console.warn("MP_WEBHOOK_SECRET não configurado: assinatura não verificada (modo de teste)");
  }

  const db = adminClient({ via: "mercado_pago" }); // autoria: "Sistema · Mercado Pago"

  // idempotência: cada notificação é gravada uma vez
  const eventId = String((body as { id?: string | number }).id ?? req.headers.get("x-request-id") ?? `${dataId}:${Date.now()}`);
  const { error: dup } = await db.from("payment_events").insert({ provider_event_id: eventId, payload: body });
  if (dup?.code === "23505") return ok("duplicate");

  // a verdade vem da API, não do corpo da notificação
  const res = await mpFetch(`/v1/orders/${dataId}`);
  if (!res.ok) {
    console.error("GET order falhou", res.status, await res.text());
    // apaga o registro do evento: sem isso, o reenvio do Mercado Pago seria ignorado como "duplicado"
    await db.from("payment_events").delete().eq("provider_event_id", eventId);
    return new Response("retry", { status: 500 }); // o Mercado Pago tenta de novo
  }
  const mp = (await res.json()) as MpOrder;

  try {
    const { outcome } = await syncMpOrder(db, mp, { source: "webhook", eventId });
    return ok(outcome);
  } catch (e) {
    console.error("falha ao aplicar a order", dataId, e);
    // libera o evento para o Mercado Pago poder reenviar (e a reconciliação também pega)
    await db.from("payment_events").delete().eq("provider_event_id", eventId);
    return new Response("retry", { status: 500 });
  }
});
