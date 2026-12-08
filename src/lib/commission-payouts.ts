/**
 * Comissão paga (0076): pagamentos do mês e ajustes pendentes. Ajuste = comissão de um mês já pago recalculada com
 * as vendas de hoje (e o %/mínimo da época) menos o que foi pago. Só servidor (chave de serviço).
 */
import { createServiceClient } from "@/lib/supabase/server";
import { commissionOf, monthRange, shiftMonth, type Sales } from "@/lib/commission";
import { loadPerformance } from "@/lib/performance";

export type Payout = {
  user_id: string;
  month: string;
  commission_cents: number;
  adjustment_cents: number;
  mob_cents: number;
  sol_cents: number;
  sales_count: number;
  mob_bp: number;
  sol_bp: number;
  min_kind: string;
  min_value: number;
  paid_at: string;
};

const ZERO: Sales = { mobCents: 0, solCents: 0, count: 0 };

/** Comissão de um mês já pago, recalculada com as vendas de hoje e as regras gravadas no pagamento. */
export function recalcOf(p: Payout, s: Sales | undefined) {
  return commissionOf(s ?? ZERO, { commission_mob_bp: p.mob_bp, commission_sol_bp: p.sol_bp, min_kind: p.min_kind, min_value: p.min_value }).cents;
}

export async function loadPayouts(userIds: string[] | null, ym: string): Promise<Payout[]> {
  let q = createServiceClient().from("commission_payouts").select("*").eq("month", ym);
  if (userIds) q = q.in("user_id", userIds);
  return ((await q).data ?? []) as unknown as Payout[];
}

/** Pagamentos dos 6 meses antes de ym (para achar ajustes). */
export async function earlierPayouts(userIds: string[] | null, ym: string): Promise<Payout[]> {
  let q = createServiceClient().from("commission_payouts").select("*").lt("month", ym).gte("month", shiftMonth(ym, -6));
  if (userIds) q = q.in("user_id", userIds);
  return ((await q).data ?? []) as unknown as Payout[];
}

/** Ajuste pendente por pessoa: soma das diferenças dos meses já pagos antes de ym. */
export async function pendingAdjustments(userIds: string[] | null, ym: string): Promise<Map<string, number>> {
  const rows = await earlierPayouts(userIds, ym);
  const out = new Map<string, number>();
  for (const month of [...new Set(rows.map((r) => r.month))]) {
    const perf = await loadPerformance(userIds, monthRange(month));
    for (const r of rows.filter((x) => x.month === month)) {
      const diff = recalcOf(r, perf.get(r.user_id)) - r.commission_cents;
      if (diff) out.set(r.user_id, (out.get(r.user_id) ?? 0) + diff);
    }
  }
  return out;
}
