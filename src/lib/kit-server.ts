import { COMPUTED_KIT_KEYS, computeKitSpecs } from "./kit";
import type { createClient } from "./supabase/server";
import type { Json } from "./supabase/database.types";

/* Ficha do kit calculada a partir das peças (ROADMAP B2). Só no servidor. */

type Sb = Awaited<ReturnType<typeof createClient>>;
type Row = { quantity: number | string; part: { name: string; specs: unknown } | null };

/** Refaz a ficha do kit (kWp, placas, potência da placa, inversor, área) a partir das peças. Sem peças, não mexe. */
export async function recomputeKitSpecs(supabase: Sb, kitId: string) {
  const { data } = await supabase.from("kit_items").select("quantity, part:products!kit_items_part_id_fkey(name, specs)").eq("kit_id", kitId);
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.length) return;
  const computed = computeKitSpecs(
    rows.map((r) => ({ quantity: Number(r.quantity), name: r.part?.name ?? "", specs: (r.part?.specs ?? null) as Record<string, unknown> | null }))
  );
  const { data: kit } = await supabase.from("products").select("specs").eq("id", kitId).single();
  const base: Record<string, unknown> = { ...((kit?.specs ?? {}) as Record<string, unknown>) };
  for (const k of COMPUTED_KIT_KEYS) delete base[k];
  await supabase.from("products").update({ specs: { ...base, ...computed } as unknown as Json }).eq("id", kitId);
}

/** Depois de salvar um produto: se é kit (tem peças), refaz a ficha dele; se é peça, refaz a dos kits que usam ela. */
export async function recomputeKitsFor(supabase: Sb, productId: string) {
  const [{ count }, { data: usedIn }] = await Promise.all([
    supabase.from("kit_items").select("*", { count: "exact", head: true }).eq("kit_id", productId),
    supabase.from("kit_items").select("kit_id").eq("part_id", productId),
  ]);
  if (count) await recomputeKitSpecs(supabase, productId);
  for (const k of usedIn ?? []) await recomputeKitSpecs(supabase, k.kit_id);
}
