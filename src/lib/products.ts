/** Especificações guardadas em products.specs (jsonb). Adicionar aqui aparece no form automaticamente. */
export const SPECS = [
  { key: "potencia_w", label: "Potência (W)", name: "Potência", unit: "W", type: "number", placeholder: "800" },
  { key: "autonomia_km", label: "Autonomia (km)", name: "Autonomia", unit: "km", type: "number", placeholder: "50" },
  { key: "velocidade_kmh", label: "Velocidade máx. (km/h)", name: "Velocidade máx.", unit: "km/h", type: "number", placeholder: "50" },
  { key: "peso_kg", label: "Peso (kg)", name: "Peso", unit: "kg", type: "number", placeholder: "24" },
  { key: "carga_max_kg", label: "Suporta até (kg)", name: "Suporta até", unit: "kg", type: "number", placeholder: "120" },
  { key: "bateria", label: "Bateria", name: "Bateria", unit: "", type: "text", placeholder: "48V 15Ah lítio" },
] as const;

/** Ficha técnica dos produtos de categoria da área Energia solar (kits). Mesmo formato de SPECS. */
export const SOLAR_SPECS = [
  { key: "potencia_kwp", label: "Potência do kit (kWp)", name: "Potência", unit: "kWp", type: "number", placeholder: "4,4" },
  { key: "geracao_kwh_mes", label: "Geração estimada (kWh/mês)", name: "Geração estimada", unit: "kWh/mês", type: "number", placeholder: "550" },
  { key: "placas_qtd", label: "Quantidade de placas", name: "Placas", unit: "placas", type: "number", placeholder: "8" },
  { key: "placa_w", label: "Potência de cada placa (W)", name: "Potência da placa", unit: "W", type: "number", placeholder: "550" },
  { key: "inversor", label: "Inversor", name: "Inversor", unit: "", type: "text", placeholder: "Microinversor 2,25 kW" },
  { key: "area_m2", label: "Área no telhado (m²)", name: "Área no telhado", unit: "m²", type: "number", placeholder: "21" },
] as const;

/** Todas as especificações (as do painel são gravadas por chave; a página mostra só as preenchidas). */
export const ALL_SPECS = [...SPECS, ...SOLAR_SPECS] as const;

export type SiteArea = "mobilidade" | "solar";
export const specsFor = (area: SiteArea | null | undefined) => (area === "solar" ? SOLAR_SPECS : SPECS);

export function formatSpec(value: string | number, unit: string) {
  const v = typeof value === "number" ? value.toLocaleString("pt-BR") : value;
  return unit ? `${v} ${unit}` : v;
}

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

export function bannerImageUrl(path: string) {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/banners/${path}`;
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
