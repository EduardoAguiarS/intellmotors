import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/payment";

/** Configurações da loja (linha única de store_settings). Cacheado por request. */
export const getSettings = cache(async (): Promise<StoreSettings> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("store_settings")
    .select(
      "pix_discount_pct, max_installments, interest_free_installments, min_installment_cents, pix_stacks_with_coupon, reserve_minutes, seller_direct_hours, release_link_hours"
    )
    .eq("id", 1)
    .maybeSingle();
  if (!data) return DEFAULT_SETTINGS;
  return { ...(data as unknown as StoreSettings), pix_discount_pct: Number(data.pix_discount_pct) };
});
