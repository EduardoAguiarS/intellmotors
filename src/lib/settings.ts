import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS, type StoreSettings } from "@/lib/payment";
import { bannerImageUrl } from "@/lib/products";

/** Configurações da loja (linha única de store_settings). Cacheado por request. */
export const getSettings = cache(async (): Promise<StoreSettings> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("store_settings")
    .select(
      "pix_discount_pct, max_installments, interest_free_installments, min_installment_cents, pix_stacks_with_coupon, reserve_minutes, seller_direct_hours, release_link_hours, online_pix_enabled, online_card_enabled"
    )
    .eq("id", 1)
    .maybeSingle();
  if (!data) return DEFAULT_SETTINGS;
  return { ...(data as unknown as StoreSettings), pix_discount_pct: Number(data.pix_discount_pct) };
});

export type Owner = {
  name: string;
  /** usuário do Instagram, sem @ */
  instagramUser: string;
  /** "@usuario" para exibir */
  handle: string;
  instagram: string;
  /** caminho no bucket banners (owner/...) ou null */
  photoPath: string | null;
  photo: string | null;
};

/** O dono da loja (selo "Escolha do Binho"), editado em Painel → Configurações. Cacheado por request. */
export const getOwner = cache(async (): Promise<Owner> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("store_settings")
    .select("owner_name, owner_instagram, owner_photo_path")
    .eq("id", 1)
    .maybeSingle();
  const user = (data?.owner_instagram || "binhosolarbombeiro").replace(/^@/, "");
  const photoPath = data?.owner_photo_path ?? null;
  return {
    name: data?.owner_name || "Binho",
    instagramUser: user,
    handle: `@${user}`,
    instagram: `https://www.instagram.com/${user}/`,
    photoPath,
    photo: photoPath ? bannerImageUrl(photoPath) : null,
  };
});

/** Garantia padrão da loja (Painel → Configurações), usada nos produtos sem garantia própria (0047, ROADMAP F1). */
export const getDefaultWarranty = cache(async (): Promise<string> => {
  const supabase = await createClient();
  const { data } = await supabase.from("store_settings").select("default_warranty").eq("id", 1).maybeSingle();
  return data?.default_warranty || "12 meses";
});
