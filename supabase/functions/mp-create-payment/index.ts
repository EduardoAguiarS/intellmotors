// mp-create-payment: cria o pagamento (Pix ou cartão) de um pedido nosso no Mercado Pago.
// Chamado pelo navegador do cliente logado (supabase.functions.invoke). O valor vem SEMPRE do banco,
// nunca do navegador. Pix: reaproveita o QR já gerado. Cartão: recebe só o token gerado pelo Brick.
import { createClient } from "npm:@supabase/supabase-js@2";
import { adminClient, cors, json, mapStatus, mpFetch, providerData, toAmount, type MpOrder } from "../_shared/mp.ts";

type Body = {
  order_id?: string;
  method?: "pix" | "card";
  card?: {
    token?: string;
    payment_method_id?: string;
    installments?: number;
    payer?: { email?: string; identification?: { type?: string; number?: string } };
  };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    // 1) quem está pedindo
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: auth } = await userClient.auth.getUser();
    const user = auth?.user;
    if (!user) return json({ error: "not_authenticated" }, 401);

    const body = (await req.json().catch(() => ({}))) as Body;
    if (!body.order_id || (body.method !== "pix" && body.method !== "card")) return json({ error: "bad_request" }, 400);

    // 2) o pedido precisa ser dele, estar aguardando e dentro da reserva
    const db = adminClient({ via: "site", actor: user.id }); // autoria: o próprio cliente
    const { data: order } = await db
      .from("orders")
      .select("id, number, user_id, status, total_cents, payment_method, max_installments, reserved_until, customer")
      .eq("id", body.order_id)
      .maybeSingle();
    if (!order || order.user_id !== user.id) return json({ error: "order_not_found" }, 404);
    if (order.status !== "awaiting_payment") return json({ error: "order_not_payable", status: order.status }, 409);
    if (!order.reserved_until || new Date(order.reserved_until) <= new Date()) return json({ error: "order_expired" }, 409);
    const expected = body.method === "pix" ? "mercadopago_pix" : "mercadopago_card";
    if (order.payment_method !== expected) return json({ error: "method_mismatch" }, 409);

    // 3) Pix já gerado e ainda pendente: sincroniza com o Mercado Pago (plano B do webhook)
    //    e devolve o mesmo QR, sem criar outro.
    if (body.method === "pix") {
      const { data: existing } = await db
        .from("payments")
        .select("id, status, provider_payment_id, provider_data")
        .eq("order_id", order.id)
        .not("provider_payment_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const pix = (existing?.provider_data as { pix?: unknown } | null)?.pix;
      if (existing?.status === "pending" && pix) {
        const r = await mpFetch(`/v1/orders/${existing.provider_payment_id}`);
        if (r.ok) {
          const mp = (await r.json()) as MpOrder;
          const st = mapStatus(mp.status);
          if (st !== "pending") {
            await db.from("payments").update({ status: st, provider_data: providerData(mp) }).eq("id", existing.id);
            if (st === "approved") await db.rpc("mark_order_paid", { p_order: order.id });
            return json({ ok: true, status: st, pix });
          }
        }
        return json({ ok: true, status: "pending", pix });
      }
    }

    // 4) pagador. Em modo teste, os dados que o Mercado Pago usa para aprovar automaticamente.
    const testMode = Deno.env.get("MP_TEST_MODE") === "true";
    const customer = (order.customer ?? {}) as { name?: string; email?: string; cpf?: string };
    const [firstName, ...rest] = (customer.name ?? "").trim().split(/\s+/);
    const cardPayer = body.card?.payer;
    const payer = {
      email: testMode ? "test_user_br@testuser.com" : cardPayer?.email || customer.email,
      first_name: testMode ? "APRO" : firstName,
      last_name: testMode ? undefined : rest.join(" ") || undefined,
      identification: {
        type: "CPF",
        number: testMode ? "12345678909" : (cardPayer?.identification?.number || customer.cpf || "").replace(/\D/g, ""),
      },
    };

    // 5) transação
    const amount = toAmount(order.total_cents);
    let transaction: Record<string, unknown>;
    let installments = 1;
    if (body.method === "pix") {
      const minutes = Math.max(5, Math.floor((new Date(order.reserved_until).getTime() - Date.now()) / 60000));
      transaction = { amount, payment_method: { id: "pix", type: "bank_transfer" }, expiration_time: `PT${minutes}M` };
    } else {
      const c = body.card;
      installments = Math.floor(Number(c?.installments) || 1);
      if (!c?.token || !c.payment_method_id) return json({ error: "bad_card" }, 400);
      if (installments < 1 || installments > (order.max_installments ?? 12)) return json({ error: "invalid_installments" }, 400);
      transaction = {
        amount,
        payment_method: { id: c.payment_method_id, type: "credit_card", token: c.token, installments },
      };
    }

    const res = await mpFetch("/v1/orders", {
      method: "POST",
      headers: { "X-Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({
        type: "online",
        processing_mode: "automatic",
        total_amount: amount,
        external_reference: order.id,
        payer,
        transactions: { payments: [transaction] },
      }),
    });
    const data = await res.json().catch(() => null);

    // cartão recusado pode voltar como erro HTTP mas com a order no corpo
    const mp = (data?.id ? data : data?.data?.id ? data.data : null) as MpOrder | null;
    if (!mp) {
      console.error("MP error", res.status, JSON.stringify(data));
      return json({ error: "mp_error", detail: data?.errors ?? data?.message ?? null }, 502);
    }

    // 6) grava (reaproveita a linha criada pelo create_order, se ainda estiver vazia)
    const status = mapStatus(mp.status);
    const row = {
      method: expected,
      status,
      amount_cents: order.total_cents,
      installments,
      provider_payment_id: mp.id,
      provider_data: providerData(mp),
    };
    const { data: placeholder } = await db
      .from("payments")
      .select("id")
      .eq("order_id", order.id)
      .is("provider_payment_id", null)
      .limit(1)
      .maybeSingle();
    if (placeholder) await db.from("payments").update(row).eq("id", placeholder.id);
    else await db.from("payments").insert({ order_id: order.id, ...row });

    // Resposta vinda direto da API do Mercado Pago (servidor ↔ servidor): pode confirmar já.
    // O webhook também confirma; mark_order_paid é idempotente.
    if (status === "approved") await db.rpc("mark_order_paid", { p_order: order.id });

    const pd = providerData(mp);
    return json({ ok: true, status, status_detail: pd.payment_status_detail ?? pd.order_status_detail, pix: pd.pix });
  } catch (e) {
    console.error(e);
    return json({ error: "internal_error" }, 500);
  }
});
