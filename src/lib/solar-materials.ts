/**
 * Materiais do orçamento solar (0067, pedido de 07/12/2026): kit + peças avulsas, valor sugerido (sem mão de obra)
 * e as opções de material com o estoque da loja do pedido. Só servidor (chave de serviço): chame depois de conferir o cargo.
 */
import { effectivePrice } from "@/lib/products";
import { estimateCost, mergeNeeds } from "@/lib/solar-cost";
import { createServiceClient } from "@/lib/supabase/server";

type Var = {
  id: string;
  name: string;
  price_cents: number;
  promo_price_cents: number | null;
  active: boolean | null;
  product_id: string;
  product: { name: string; active: boolean | null; category: { area: string | null; site_visible: boolean | null } | null } | null;
};

export type MaterialOption = { id: string; label: string; priceCents: number; available: number };
export type MaterialItem = { variant_id: string; label: string; quantity: number; unit_price_cents: number };

const labelOf = (v: Var | undefined) =>
  v ? `${v.product?.name ?? "?"}${v.name !== "Padrão" ? ` · ${v.name}` : ""}` : "Material removido do cadastro";

/** `withCost`: só para quem tem "Custo e margem" (costs/read). Inclui o custo estimado pelo custo médio da loja. */
export async function loadSolarMaterials(quoteId: string, storeId: string, kitId: string | null, withCost = false) {
  const sb = createServiceClient();
  const [{ data: itemRows }, { data: varRows }, { data: kitRows }, { data: stockRows }] = await Promise.all([
    sb.from("solar_quote_items").select("variant_id, quantity, unit_price_cents").eq("quote_id", quoteId).order("created_at"),
    sb.from("product_variants").select("id, name, price_cents, promo_price_cents, active, product_id, product:products(name, active, category:categories(area, site_visible))"),
    sb.from("kit_items").select("kit_id"),
    sb.from("store_stock").select("variant_id, stock, reserved").eq("store_id", storeId),
  ]);
  const variants = (varRows ?? []) as unknown as Var[];
  const byId = new Map(variants.map((v) => [v.id, v]));
  const kitIds = new Set((kitRows ?? []).map((k) => k.kit_id));
  const avail = new Map((stockRows ?? []).map((s) => [s.variant_id, Math.max(0, s.stock - s.reserved)]));

  const items: MaterialItem[] = (itemRows ?? []).map((i) => ({ ...i, label: labelOf(byId.get(i.variant_id)) }));
  const kitVariant = kitId
    ? variants.filter((v) => v.product_id === kitId).sort((a, b) => Number(b.active !== false) - Number(a.active !== false))[0]
    : undefined;
  const kitPriceCents = kitVariant ? effectivePrice(kitVariant) : 0;
  const suggestedCents = kitPriceCents + items.reduce((n, i) => n + i.quantity * i.unit_price_cents, 0);
  const options: MaterialOption[] = variants
    // só "Peças e materiais" da área solar: categoria solar fora do site. Kits (categoria solar no site) ficam no campo Kit.
    .filter((v) => v.active !== false && v.product?.active !== false && v.product?.category?.area === "solar" && v.product.category.site_visible === false && !kitIds.has(v.product_id))
    .map((v) => ({ id: v.id, label: labelOf(v), priceCents: effectivePrice(v), available: avail.get(v.id) ?? 0 }))
    .sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));

  let cost: { costCents: number; missing: number } | null = null;
  if (withCost) {
    // mesma regra da reserva (0067): cada peça do kit usa a primeira variação (ativa primeiro, depois pelo id)
    const rank = (v: Var) => (v.active === true ? 0 : v.active === false ? 1 : 2);
    const firstVariant = (productId: string) =>
      variants.filter((v) => v.product_id === productId).sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : 1))[0]?.id;
    const [{ data: parts }, { data: costs }] = await Promise.all([
      kitId ? sb.from("kit_items").select("part_id, quantity").eq("kit_id", kitId) : Promise.resolve({ data: [] as { part_id: string; quantity: number }[] }),
      sb.from("store_stock_cost").select("variant_id, avg_cost_cents").eq("store_id", storeId),
    ]);
    const needs = mergeNeeds([
      ...(parts ?? []).flatMap((k) => {
        const v = firstVariant(k.part_id);
        return v ? [{ variant_id: v, quantity: Number(k.quantity) }] : [];
      }),
      ...items.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
    ]);
    cost = needs.size ? estimateCost(needs, new Map((costs ?? []).map((c) => [c.variant_id, c.avg_cost_cents]))) : null;
  }
  return { items, options, kitPriceCents, suggestedCents, cost };
}
