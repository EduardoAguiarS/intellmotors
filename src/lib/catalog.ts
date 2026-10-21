import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { cheapestVariant, discountPct, effectivePrice, publicImageUrl, sortImages } from "@/lib/products";
import {
  PRODUCT_PAYMENT_COLUMNS, interestFreeOffer, pixPrice, rulesFor, type ProductPaymentOverrides, type StoreSettings,
} from "@/lib/payment";

/** Colunas necessárias para montar um card de produto. */
export const CARD_SELECT = `id, name, slug, brand, created_at, category_id, free_shipping, ${PRODUCT_PAYMENT_COLUMNS}, category:categories(name, slug), variants:product_variants(id, price_cents, promo_price_cents, stock, reserved, active), images:product_images(storage_path, sort_order)`;

type CardRow = ProductPaymentOverrides & {
  free_shipping: boolean | null;
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  created_at: string | null;
  category: { name: string; slug: string } | null;
  variants: { id: string; price_cents: number; promo_price_cents: number | null; stock: number; reserved: number; active: boolean | null }[];
  images: { storage_path: string; sort_order: number | null }[];
};

export type ProductCardData = {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  categoryName: string | null;
  cover: string | null;
  price: number;
  oldPrice: number | null;
  off: number;
  pixPrice: number;
  offer: { n: number; each: number } | null;
  soldOut: boolean;
  multiPrice: boolean;
  freeShipping: boolean;
  createdAt: string;
};

function toCard(p: CardRow, settings: StoreSettings): ProductCardData | null {
  const v = cheapestVariant(p.variants);
  if (!v) return null;
  const active = p.variants.filter((x) => x.active !== false);
  const cover = sortImages(p.images)[0];
  const price = effectivePrice(v);
  const rules = rulesFor(settings, p);
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    brand: p.brand,
    categoryName: p.category?.name ?? null,
    cover: cover ? publicImageUrl(cover.storage_path) : null,
    price,
    oldPrice: v.promo_price_cents ? v.price_cents : null,
    off: discountPct(v),
    pixPrice: pixPrice(price, rules.pixPct),
    offer: interestFreeOffer(price, rules),
    soldOut: active.every((x) => x.stock - x.reserved <= 0),
    multiPrice: new Set(active.map(effectivePrice)).size > 1,
    freeShipping: !!p.free_shipping,
    createdAt: p.created_at ?? "",
  };
}

export function toCards(rows: unknown, settings: StoreSettings): ProductCardData[] {
  return ((rows ?? []) as CardRow[]).map((r) => toCard(r, settings)).filter((c): c is ProductCardData => !!c);
}

export const getCategories = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, name, slug").eq("active", true).order("sort_order");
  return data ?? [];
});
