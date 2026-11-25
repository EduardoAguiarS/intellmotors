import { createServiceClient } from "@/lib/supabase/server";
import { partKindOf, type PartKind } from "@/lib/kit";
import { publicImageUrl, sortImages, type ImageRow } from "@/lib/products";

/*
 * Peças do kit para a página do site. As peças ficam em categorias fora do site (0058): visitante não lê esses
 * produtos. Aqui a leitura é com a chave de serviço, só do kit aberto e só dos campos que a página mostra.
 */
export type KitPart = {
  id: string;
  name: string;
  description: string | null;
  specs: Record<string, unknown> | null;
  kind: PartKind | null;
  quantity: number;
  unit: string;
  image: string | null;
};

export async function getKitParts(kitId: string): Promise<KitPart[]> {
  const db = createServiceClient();
  const { data: items } = await db.from("kit_items").select("part_id, quantity, unit, sort_order").eq("kit_id", kitId).order("sort_order");
  if (!items?.length) return [];
  const { data: parts } = await db
    .from("products")
    .select("id, name, description, specs, images:product_images(*)")
    .in("id", items.map((i) => i.part_id));
  const byId = new Map((parts ?? []).map((p) => [p.id, p]));
  return items.flatMap((i) => {
    const p = byId.get(i.part_id);
    if (!p) return [];
    const specs = (p.specs ?? null) as Record<string, unknown> | null;
    const img = sortImages(((p as unknown as { images: ImageRow[] }).images ?? []))[0];
    return [{
      id: p.id,
      name: p.name,
      description: p.description ?? null,
      specs,
      kind: partKindOf(specs),
      quantity: Number(i.quantity),
      unit: i.unit,
      image: img ? publicImageUrl(img.storage_path) : null,
    }];
  });
}
