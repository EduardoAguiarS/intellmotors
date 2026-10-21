/** Especificações guardadas em products.specs (jsonb). Adicionar aqui aparece no form automaticamente. */
export const SPECS = [
  { key: "potencia_w", label: "Potência (W)", type: "number", placeholder: "800" },
  { key: "autonomia_km", label: "Autonomia (km)", type: "number", placeholder: "50" },
  { key: "velocidade_kmh", label: "Velocidade máx. (km/h)", type: "number", placeholder: "50" },
  { key: "peso_kg", label: "Peso (kg)", type: "number", placeholder: "24" },
  { key: "carga_max_kg", label: "Suporta até (kg)", type: "number", placeholder: "120" },
  { key: "bateria", label: "Bateria", type: "text", placeholder: "48V 15Ah lítio" },
] as const;

export type Specs = Record<string, string | number>;

export const MAX_IMAGES = 8;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type VariantRow = {
  id: string;
  name: string;
  sku: string | null;
  price_cents: number;
  promo_price_cents: number | null;
  stock: number;
  reserved: number;
  min_stock: number | null;
  active: boolean | null;
};

export type ImageRow = { id: string; storage_path: string; sort_order: number | null; alt: string | null };

export function publicImageUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/products/${path}`;
}

export function sortImages<T extends { sort_order: number | null }>(imgs: T[] | null | undefined) {
  return [...(imgs ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

export const effectivePrice = (v: Pick<VariantRow, "price_cents" | "promo_price_cents">) =>
  v.promo_price_cents ?? v.price_cents;

/** Variação ativa mais barata (preço com promo), para mostrar "a partir de". */
export function cheapestVariant<T extends Pick<VariantRow, "price_cents" | "promo_price_cents" | "active">>(variants: T[]) {
  const active = variants.filter((v) => v.active !== false);
  if (!active.length) return null;
  return active.reduce((min, v) => (effectivePrice(v) < effectivePrice(min) ? v : min));
}

export const discountPct = (v: Pick<VariantRow, "price_cents" | "promo_price_cents">) =>
  v.promo_price_cents ? Math.round((1 - v.promo_price_cents / v.price_cents) * 100) : 0;

export const isFeatured = (f: unknown) => (Array.isArray(f) ? f.length > 0 : !!f);
