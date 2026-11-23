/**
 * Páginas públicas das lojas (multiloja fase 3 · /lojas e /lojas/[slug]). Só servidor.
 * Só aparecem lojas ATIVAS com "Vende pelo site" ligado (mesma regra do resto do site: getOnlineStores).
 */
import { cache } from "react";
import { createServiceClient } from "@/lib/supabase/server";
import { getOnlineStores, type StockMap } from "@/lib/site-store";
import type { Store } from "@/lib/stores";

/** Loja pública pelo slug do endereço (/lojas/presidente-venceslau). Uma vez por requisição. */
export const getPublicStore = cache(async (slug: string): Promise<Store | null> => {
  return (await getOnlineStores()).find((s) => s.slug === slug) ?? null;
});

/**
 * Saldo das variações NESTA loja (para "Pronta entrega nesta loja").
 * `null` na loja principal: o número da variação já é o dela (0038), como em getSiteStockMap.
 */
export async function stockMapFor(store: Store): Promise<StockMap | null> {
  if (store.is_default) return null;
  const { data } = await createServiceClient().from("store_stock").select("variant_id, stock, reserved").eq("store_id", store.id);
  return new Map((data ?? []).map((r) => [r.variant_id, { stock: r.stock, reserved: r.reserved }]));
}

/**
 * Links do Google Maps pelo endereço (sem chave de API): mapa embutido e "Como chegar".
 * Endereço no formato que o Maps reconhece (vírgulas, "Cidade - UF", CEP com hífen); com travessões ele só acha a cidade.
 */
export function mapLinks(s: Store) {
  const cep = s.cep ? s.cep.replace(/\D/g, "").replace(/^(\d{5})(\d{3})$/, "$1-$2") : null;
  const where = [[s.street, s.number].filter(Boolean).join(", "), s.district, `${s.city} - ${s.state}`, cep, "Brasil"]
    .filter(Boolean)
    .join(", ");
  // com a posição cadastrada (0050), o ponto exato; sem ela, o endereço
  const q = s.latitude != null && s.longitude != null ? `${s.latitude},${s.longitude}` : encodeURIComponent(where);
  return {
    embed: `https://www.google.com/maps?q=${q}&output=embed`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${q}`,
  };
}
