/**
 * Vendas do mês por pessoa (0069). Só servidor (chave de serviço): chame depois de conferir quem pode ver.
 * Mobilidade: pedidos pagos atribuídos ao vendedor (orders.seller_id), sem o frete, pela data do pagamento.
 * Solar: orçamentos Fechados pelo responsável (handled_by), valor fechado, pela data do fechamento.
 */
import { createServiceClient } from "@/lib/supabase/server";
import type { Sales } from "@/lib/commission";

const PAID = ["paid", "preparing", "ready_for_pickup", "out_for_delivery", "delivered"];

export async function loadPerformance(userIds: string[] | null, m: { start: Date; end: Date }) {
  const db = createServiceClient();
  let o = db
    .from("orders")
    .select("seller_id, status, total_cents, delivery_fee_cents, paid_at, created_at")
    .not("seller_id", "is", null)
    .gte("created_at", new Date(m.start.getTime() - 90 * 86400000).toISOString())
    .lt("created_at", m.end.toISOString())
    .limit(10000);
  let s = db
    .from("solar_quotes")
    .select("handled_by, closed_cents")
    .eq("status", "won")
    .not("handled_by", "is", null)
    .gte("closed_at", m.start.toISOString())
    .lt("closed_at", m.end.toISOString())
    .limit(10000);
  if (userIds) {
    o = o.in("seller_id", userIds);
    s = s.in("handled_by", userIds);
  }
  const [{ data: orders }, { data: quotes }] = await Promise.all([o, s]);
  const map = new Map<string, Sales>();
  const get = (id: string) => {
    let x = map.get(id);
    if (!x) map.set(id, (x = { mobCents: 0, solCents: 0, count: 0, mobCount: 0, solCount: 0 }));
    return x;
  };
  for (const r of orders ?? []) {
    const when = new Date(r.paid_at ?? r.created_at ?? 0);
    if (!r.seller_id || !PAID.includes(r.status) || when < m.start || when >= m.end) continue;
    const x = get(r.seller_id);
    x.mobCents += r.total_cents - (r.delivery_fee_cents ?? 0);
    x.count++;
    x.mobCount = (x.mobCount ?? 0) + 1;
  }
  for (const q of quotes ?? []) {
    if (!q.handled_by) continue;
    const x = get(q.handled_by);
    x.solCents += q.closed_cents ?? 0;
    x.count++;
    x.solCount = (x.solCount ?? 0) + 1;
  }
  return map;
}
