"use server";

import { createClient } from "@/lib/supabase/server";

/** Status atual do pedido (RLS: só o dono enxerga). Usado para a página se atualizar quando o pagamento cai. */
export async function getOrderStatus(orderId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("orders").select("status").eq("id", orderId).maybeSingle();
  return data?.status ?? null;
}
