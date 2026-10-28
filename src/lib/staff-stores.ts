/**
 * Lojas de cada pessoa da equipe (multiloja · etapa 3c). Só servidor, chave de serviço:
 * chame depois de conferir a permissão staff:write (painel) ou o convite (aceite).
 *
 * staff_users.all_stores = true  → vê todas as lojas
 * staff_users.all_stores = false → vê só as de staff_store_access
 * Superadmin vê todas sempre (ver getStoreScope).
 */
import { createServiceClient } from "@/lib/supabase/server";
import type { StoreScope } from "@/lib/admin-store";

export type StoreAccess = { all: boolean; ids: string[] };

/**
 * Lê "Lojas" do formulário (checkbox all_stores + store_ids marcados) e confere se QUEM ESTÁ DANDO o acesso
 * pode dar: quem não vê todas as lojas não libera "todas" nem lojas que não vê.
 * Com uma loja só no sistema, o formulário não mostra o campo e vale "todas".
 */
export function readStoreAccess(fd: FormData, giver: StoreScope): StoreAccess | { error: string } {
  if (!fd.has("store_access")) return { all: true, ids: [] }; // campo não exibido (uma loja só)
  const all = fd.get("all_stores") === "on";
  const visible = new Set(giver.stores.map((s) => s.id));
  const ids = [...new Set(fd.getAll("store_ids").map(String))].filter((id) => visible.has(id));

  if (all && !giver.canAll) return { error: "Você só pode dar acesso às lojas que você vê. Escolha as lojas." };
  if (!all && ids.length === 0) return { error: "Escolha pelo menos uma loja (ou marque “Todas as lojas”)." };
  return { all, ids: all ? [] : ids };
}

/** Grava as lojas da pessoa (substitui as anteriores). */
export async function saveStoreAccess(userId: string, access: StoreAccess) {
  const sb = createServiceClient();
  const { error } = await sb.from("staff_users").update({ all_stores: access.all }).eq("user_id", userId);
  if (error) return error.message;
  await sb.from("staff_store_access").delete().eq("user_id", userId);
  if (!access.all && access.ids.length) {
    const { error: e2 } = await sb
      .from("staff_store_access")
      .insert(access.ids.map((store_id) => ({ user_id: userId, store_id })));
    if (e2) return e2.message;
  }
  return null;
}

/** Lojas de cada pessoa, para a lista da equipe. */
export async function storeAccessByUser() {
  const { data } = await createServiceClient().from("staff_store_access").select("user_id, store_id");
  const map = new Map<string, string[]>();
  for (const r of data ?? []) map.set(r.user_id, [...(map.get(r.user_id) ?? []), r.store_id]);
  return map;
}
