// mp-reconcile: plano B do webhook do Mercado Pago.
//
// O webhook depende do Mercado Pago avisar. Se o aviso não chega (instabilidade, deploy no meio,
// assinatura errada), o pedido ficaria "aguardando pagamento" com o estoque preso até expirar,
// mesmo com o cliente tendo pago. Aqui é o contrário: NÓS perguntamos ao Mercado Pago como está
// cada pagamento pendente e aplicamos a mesma regra do webhook (syncMpOrder).
//
// Dois jeitos de chamar:
//   1) Agendado (pg_cron a cada 5 min, migration 0025): header x-reconcile-secret = MP_RECONCILE_SECRET.
//      Verifica todos os pagamentos pendentes dos últimos dias.
//   2) Botão "Verificar no Mercado Pago" no pedido do painel: JWT de um operador com permissão
//      orders:write, e body { order_id }. Verifica só aquele pedido.
//
// Publicar com --no-verify-jwt (o agendamento usa o segredo próprio; o JWT do operador é conferido aqui dentro).
import { createClient } from "npm:@supabase/supabase-js@2";
import { adminClient, cors, json, mpFetch, safeEqual, syncMpOrder, type MpOrder, type SyncOutcome } from "../_shared/mp.ts";

const MAX_PER_RUN = 40; // limite por rodada (a próxima rodada pega o resto)
const LOOKBACK_DAYS = 3; // pagamento pendente mais velho que isso já expirou no Mercado Pago

type Caller = { kind: "cron" } | { kind: "staff"; userId: string };

async function whoIsCalling(req: Request): Promise<Caller | null> {
  const secret = Deno.env.get("MP_RECONCILE_SECRET");
  const sent = req.headers.get("x-reconcile-secret");
  if (secret && sent && safeEqual(sent, secret)) return { kind: "cron" };

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: auth } = await userClient.auth.getUser();
  if (!auth?.user) return null;
  const { data: allowed } = await userClient.rpc("has_permission", { p_module: "orders", p_action: "write" });
  return allowed === true ? { kind: "staff", userId: auth.user.id } : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const caller = await whoIsCalling(req);
  if (!caller) return json({ error: "unauthorized" }, 401);

  const body = (await req.json().catch(() => ({}))) as { order_id?: string };
  if (caller.kind === "staff" && !body.order_id) return json({ error: "order_id_required" }, 400);

  // autoria: "Sistema · verificação do Mercado Pago"; pelo botão do painel, fica o nome de quem clicou
  const db = adminClient({ via: "mp_verificacao", actor: caller.kind === "staff" ? caller.userId : null });
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();

  let query = db
    .from("payments")
    .select("id, order_id, provider_payment_id")
    .eq("status", "pending")
    .not("provider_payment_id", "is", null)
    .order("created_at", { ascending: true })
    .limit(MAX_PER_RUN);
  query = body.order_id ? query.eq("order_id", body.order_id) : query.gte("created_at", since);

  const { data: pending, error } = await query;
  if (error) {
    console.error("consulta de pendentes falhou", error);
    return json({ error: "db_error" }, 500);
  }

  const results: { order_id: string; order_number?: number; outcome: SyncOutcome | "mp_error" }[] = [];

  for (const p of pending ?? []) {
    try {
      const res = await mpFetch(`/v1/orders/${p.provider_payment_id}`);
      if (!res.ok) {
        console.error("GET order falhou", p.provider_payment_id, res.status, await res.text());
        results.push({ order_id: p.order_id, outcome: "mp_error" });
        continue;
      }
      const mp = (await res.json()) as MpOrder;
      const r = await syncMpOrder(db, mp, { source: "reconcile" });
      results.push({ order_id: p.order_id, order_number: r.orderNumber, outcome: r.outcome });

      // confirmado por aqui = o aviso do Mercado Pago não tinha chegado. Fica no histórico do pedido.
      if (r.outcome === "paid") {
        await db.from("audit_log").insert({
          actor: caller.kind === "staff" ? caller.userId : null,
          action: "payment.reconciled",
          entity: "orders",
          entity_id: p.order_id,
          data: { mp_order: mp.id, source: caller.kind === "staff" ? "manual" : "automatic" },
        });
      }
    } catch (e) {
      console.error("falha ao reconciliar", p.order_id, e);
      results.push({ order_id: p.order_id, outcome: "mp_error" });
    }
  }

  const count = (o: string) => results.filter((r) => r.outcome === o).length;
  const summary = {
    checked: results.length,
    paid: count("paid"),
    updated: count("updated"),
    after_expiry: count("after_expiry"),
    amount_mismatch: count("amount_mismatch"),
    errors: count("mp_error"),
  };
  if (summary.paid || summary.errors || summary.after_expiry || summary.amount_mismatch) console.log("mp-reconcile", summary);

  return json({ ok: true, ...summary, results });
});
