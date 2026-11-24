import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { cheapestVariant, discountPct, effectivePrice, publicImageUrl, sortImages, type SiteArea } from "@/lib/products";
import { colorOf } from "@/lib/colors";
import {
  PRODUCT_PAYMENT_COLUMNS, interestFreeOffer, pixPrice, rulesFor, type ProductPaymentOverrides, type StoreSettings,
} from "@/lib/payment";

/** Colunas necessárias para montar um card de produto. */
export const CARD_SELECT = `id, name, slug, brand, created_at, category_id, free_shipping, binho_pick, quote_only, specs, ${PRODUCT_PAYMENT_COLUMNS}, category:categories(name, slug, area), variants:product_variants(id, name, price_cents, promo_price_cents, stock, reserved, active), images:product_images(storage_path, sort_order, variant_id)`;

type CardRow = ProductPaymentOverrides & {
  free_shipping: boolean | null;
  binho_pick: boolean | null;
  quote_only: boolean | null;
  specs: Record<string, string | number> | null;
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  created_at: string | null;
  category: { name: string; slug: string; area?: string | null } | null;
  variants: { id: string; name: string; price_cents: number; promo_price_cents: number | null; stock: number; reserved: number; active: boolean | null }[];
  images: { storage_path: string; sort_order: number | null; variant_id: string | null }[];
};

/** "800 W, 50 km de autonomia" a partir das especificações (só o que estiver preenchido). */
function taglineOf(specs: CardRow["specs"]) {
  const s = specs ?? {};
  const parts = [
    s.potencia_w ? `${Number(s.potencia_w).toLocaleString("pt-BR")} W` : null,
    s.autonomia_km ? `${s.autonomia_km} km de autonomia` : null,
    !s.autonomia_km && s.velocidade_kmh ? `até ${s.velocidade_kmh} km/h` : null,
  ].filter(Boolean);
  return parts.join(", ") || null;
}

export type ProductCardData = {
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  categoryName: string | null;
  categorySlug: string | null;
  tagline: string | null;
  /** cores das variações ativas (só as que têm nome de cor) */
  colors: { name: string; hex: string }[];
  specs: Record<string, string | number>;
  cover: string | null;
  price: number;
  oldPrice: number | null;
  off: number;
  pixPrice: number;
  offer: { n: number; each: number } | null;
  soldOut: boolean;
  multiPrice: boolean;
  freeShipping: boolean;
  /** selo "Escolha do Binho" */
  binhoPick: boolean;
  /** área do site (pela categoria) e "só orçamento": kit solar nunca aparece como esgotado */
  area: SiteArea;
  quoteOnly: boolean;
  createdAt: string;
};

function toCard(p: CardRow, settings: StoreSettings): ProductCardData | null {
  const v = cheapestVariant(p.variants);
  if (!v) return null;
  const active = p.variants.filter((x) => x.active !== false);
  // capa do produto = primeira foto geral ("Todas"); só usa foto de variação se não houver geral
  const cover = sortImages(p.images.filter((i) => !i.variant_id))[0] ?? sortImages(p.images)[0];
  const price = effectivePrice(v);
  const rules = rulesFor(settings, p);
  const area: SiteArea = p.category?.area === "solar" ? "solar" : "mobilidade";
  // área solar: sempre orçamento (a loja vende a instalação completa, não peça avulsa)
  const quoteOnly = !!p.quote_only || area === "solar";
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    brand: p.brand,
    categoryName: p.category?.name ?? null,
    categorySlug: p.category?.slug ?? null,
    tagline: taglineOf(p.specs),
    colors: active
      .map((x) => ({ name: x.name, hex: colorOf(x.name) }))
      .filter((c): c is { name: string; hex: string } => !!c.hex)
      .filter((c, i, arr) => arr.findIndex((o) => o.hex === c.hex) === i),
    specs: (p.specs ?? {}) as Record<string, string | number>,
    cover: cover ? publicImageUrl(cover.storage_path) : null,
    price,
    oldPrice: v.promo_price_cents ? v.price_cents : null,
    off: discountPct(v),
    pixPrice: pixPrice(price, rules.pixPct),
    offer: interestFreeOffer(price, rules),
    soldOut: !quoteOnly && active.every((x) => x.stock - x.reserved <= 0),
    multiPrice: new Set(active.map(effectivePrice)).size > 1,
    freeShipping: !!p.free_shipping,
    binhoPick: !!p.binho_pick,
    area,
    quoteOnly,
    createdAt: p.created_at ?? "",
  };
}

/* ---------- medidores (potência, autonomia, velocidade) ---------- */

export type Meter = { key: string; label: string; value: string; unit: string; ratio: number };
export type SpecScale = Record<"potencia_w" | "autonomia_km" | "velocidade_kmh" | "potencia_kwp" | "geracao_kwh_mes", number>;

const METERS = [
  { key: "potencia_w", label: "Potência", unit: "W" },
  { key: "autonomia_km", label: "Autonomia", unit: "km" },
  { key: "velocidade_kmh", label: "Velocidade", unit: "km/h" },
  { key: "potencia_kwp", label: "Potência", unit: "kWp" },
  { key: "geracao_kwh_mes", label: "Geração", unit: "kWh/mês" },
] as const;

/** Maior valor de cada especificação no conjunto: é o "100%" das barras. */
export function specScaleOf(cards: { specs: Record<string, string | number> | null }[]): SpecScale {
  const max = (k: keyof SpecScale) => Math.max(1, ...cards.map((c) => Number(c.specs?.[k]) || 0));
  return {
    potencia_w: max("potencia_w"),
    autonomia_km: max("autonomia_km"),
    velocidade_kmh: max("velocidade_kmh"),
    potencia_kwp: max("potencia_kwp"),
    geracao_kwh_mes: max("geracao_kwh_mes"),
  };
}

export function metersOf(specs: Record<string, string | number>, scale: SpecScale, only?: (keyof SpecScale)[]): Meter[] {
  return METERS.filter((m) => (!only || only.includes(m.key)) && Number(specs[m.key]) > 0).map((m) => {
    const n = Number(specs[m.key]);
    // mínimo de 18% para um valor pequeno ainda aparecer como "tem"
    return { key: m.key, label: m.label, unit: m.unit, value: n.toLocaleString("pt-BR"), ratio: Math.max(0.18, Math.min(1, n / scale[m.key])) };
  });
}

/**
 * `stock`: saldo da loja que o site está mostrando (`getSiteStockMap()` em lib/site-store). Sem ele (ou na loja
 * principal), vale o número da variação, que é o da principal.
 */
export function toCards(
  rows: unknown,
  settings: StoreSettings,
  stock: Map<string, { stock: number; reserved: number }> | null = null
): ProductCardData[] {
  return ((rows ?? []) as CardRow[])
    .map((r) => {
      if (!stock) return r;
      return {
        ...r,
        variants: r.variants.map((v) => ({ ...v, stock: stock.get(v.id)?.stock ?? 0, reserved: stock.get(v.id)?.reserved ?? 0 })),
      };
    })
    .map((r) => toCard(r, settings))
    .filter((c): c is ProductCardData => !!c);
}

/** Categorias ativas; com `area`, só as daquela área do site (ROADMAP A2). */
export const getCategories = cache(async (area?: SiteArea) => {
  const supabase = await createClient();
  let q = supabase.from("categories").select("id, name, slug, icon, area").eq("active", true).eq("site_visible", true).order("sort_order").order("name");
  if (area) q = q.eq("area", area);
  const { data } = await q;
  return data ?? [];
});
