// Acesso ao Mercado Pago (API de Orders). Roda só nas Edge Functions: o Access Token nunca vai ao navegador.
import { createClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

/**
 * Cliente com a chave de serviço. `via` e `actor` dizem ao banco quem fez cada gravação (autoria, migration 0040):
 * via = "mercado_pago" (aviso do Mercado Pago), "mp_verificacao" (verificação automática ou botão do painel),
 * "site" (cliente pagando); actor = id da pessoa, quando há uma (cliente pagando, operador que clicou).
 */
export function adminClient(who: { via: string; actor?: string | null }) {
  const headers: Record<string, string> = { "x-actor-via": who.via };
  if (who.actor) headers["x-actor"] = who.actor;
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
    global: { headers },
  });
}

export function mpFetch(path: string, init: RequestInit = {}) {
  const token = Deno.env.get("MP_ACCESS_TOKEN");
  if (!token) throw new Error("MP_ACCESS_TOKEN não configurado (npx supabase secrets set MP_ACCESS_TOKEN=...)");
  return fetch(`https://api.mercadopago.com${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });
}

/** Comparação de segredos em tempo constante (não vaza, pelo tempo de resposta, quantos caracteres bateram). */
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Centavos → "4091.00" (a API de Orders recebe valores como string). */
export const toAmount = (cents: number) => (cents / 100).toFixed(2);

export type PaymentStatus = "pending" | "approved" | "rejected" | "cancelled" | "refunded";

/** Status da order do Mercado Pago → status da nossa tabela payments. */
export function mapStatus(s?: string | null): PaymentStatus {
  switch (s) {
    case "processed":
      return "approved";
    case "failed":
      return "rejected";
    case "canceled":
    case "cancelled":
    case "expired":
      return "cancelled";
    case "refunded":
    case "charged_back":
      return "refunded";
    default:
      return "pending"; // created, processing, action_required…
  }
}

export type MpOrder = {
  id: string;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_amount?: string;
  total_paid_amount?: string;
  transactions?: {
    payments?: {
      id?: string;
      status?: string;
      status_detail?: string;
      amount?: string;
      payment_method?: {
        id?: string;
        type?: string;
        installments?: number;
        qr_code?: string;
        qr_code_base64?: string;
        ticket_url?: string;
      };
    }[];
  };
};

/** Dados do Pix que guardamos e mostramos (sem nada sensível). */
export function pixFrom(o: MpOrder) {
  const pm = o.transactions?.payments?.[0]?.payment_method;
  return pm?.qr_code ? { qr_code: pm.qr_code, qr_code_base64: pm.qr_code_base64 ?? null, ticket_url: pm.ticket_url ?? null } : null;
}

/** Resumo da resposta para payments.provider_data (não guarda token de cartão nem dados do pagador). */
export function providerData(o: MpOrder) {
  const p = o.transactions?.payments?.[0];
  return {
    order_status: o.status ?? null,
    order_status_detail: o.status_detail ?? null,
    payment_id: p?.id ?? null,
    payment_status: p?.status ?? null,
    payment_status_detail: p?.status_detail ?? null,
    payment_method: p?.payment_method?.id ?? null,
    installments: p?.payment_method?.installments ?? null,
    pix: pixFrom(o),
  };
}

// ------------------------------------------------------------------
// Aplicar o estado de uma order do Mercado Pago no nosso banco.
// Usado pelo webhook (aviso do Mercado Pago) e pela reconciliação (nós perguntamos).
// Mesma regra nos dois caminhos: idempotente, confere valor, nunca confirma pedido expirado.
// ------------------------------------------------------------------

type Db = ReturnType<typeof adminClient>;

export type SyncOutcome =
  | "paid" // pedido estava aguardando e foi confirmado agora
  | "updated" // status do pagamento mudou (ex.: pendente → recusado)
  | "unchanged" // nada novo
  | "amount_mismatch" // aprovado com valor menor que o total: não confirma, avisa o admin
  | "after_expiry" // aprovado depois que o pedido expirou/foi cancelado: avisa o admin
  | "order_not_found"
  | "no_reference";

/** Grava um aviso no histórico do pedido só uma vez (o mesmo problema não aparece repetido). */
async function auditOnce(db: Db, action: string, orderId: string, data: Record<string, unknown>) {
  const { count } = await db
    .from("audit_log")
    .select("id", { count: "exact", head: true })
    .eq("action", action)
    .eq("entity", "orders")
    .eq("entity_id", orderId);
  if (count) return;
  await db.from("audit_log").insert({ action, entity: "orders", entity_id: orderId, data });
}

export async function syncMpOrder(
  db: Db,
  mp: MpOrder,
  opts: { source: "webhook" | "reconcile"; eventId?: string }
): Promise<{ outcome: SyncOutcome; orderId?: string; orderNumber?: number; status?: PaymentStatus }> {
  if (!mp.external_reference) return { outcome: "no_reference" };

  const { data: order } = await db
    .from("orders")
    .select("id, number, status, total_cents")
    .eq("id", mp.external_reference)
    .maybeSingle();
  if (!order) return { outcome: "order_not_found" };

  const status = mapStatus(mp.status);
  const base = { orderId: order.id as string, orderNumber: order.number as number, status };

  // atualiza (ou cria) a linha do pagamento
  const { data: payment } = await db.from("payments").select("id, status").eq("provider_payment_id", mp.id).maybeSingle();
  const pm = mp.transactions?.payments?.[0]?.payment_method;
  let changed: boolean;
  if (payment) {
    changed = payment.status !== status;
    await db.from("payments").update({ status, provider_data: providerData(mp) }).eq("id", payment.id);
    if (opts.eventId) await db.from("payment_events").update({ payment_id: payment.id }).eq("provider_event_id", opts.eventId);
  } else {
    changed = true;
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

  if (status !== "approved") return { outcome: changed ? "updated" : "unchanged", ...base };

  const paid = Math.round(Number(mp.total_paid_amount ?? mp.total_amount ?? 0) * 100);
  if (paid < order.total_cents) {
    await auditOnce(db, "payment.amount_mismatch", order.id, {
      mp_order: mp.id,
      paid_cents: paid,
      total_cents: order.total_cents,
      source: opts.source,
    });
    return { outcome: "amount_mismatch", ...base };
  }

  if (order.status === "awaiting_payment") {
    const { error } = await db.rpc("mark_order_paid", { p_order: order.id });
    if (error) throw error;
    return { outcome: "paid", ...base };
  }

  if (order.status === "expired" || order.status === "cancelled") {
    // pagou depois que a reserva caiu: o admin precisa ver (estornar ou repor manualmente)
    await auditOnce(db, "payment.after_expiry", order.id, {
      mp_order: mp.id,
      order_number: order.number,
      order_status: order.status,
      source: opts.source,
    });
    return { outcome: "after_expiry", ...base };
  }

  return { outcome: changed ? "updated" : "unchanged", ...base };
}
