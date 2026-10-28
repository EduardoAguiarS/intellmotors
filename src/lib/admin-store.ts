/**
 * Loja escolhida no painel (multiloja · etapa 3b). Só servidor.
 *
 * - Quem pode ver as lojas: superadmin e quem tem "todas as lojas" (staff_users.all_stores) veem todas;
 *   os demais, só as lojas liberadas em staff_store_access (a tela de equipe por loja chega na 3c).
 * - A escolha fica num cookie do aparelho; "todas" só existe para quem vê todas as lojas.
 * - current = null significa "Todas as lojas" (sem filtro).
 */
import { cache } from "react";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";

export const STORE_COOKIE = "painel_loja";
export const ALL_STORES = "todas";

export type AdminStore = {
  id: string;
  name: string;
  city: string;
  state: string;
  active: boolean;
  is_default: boolean;
};

export type StoreScope = {
  /** lojas que a pessoa pode ver (ativas e inativas) */
  stores: AdminStore[];
  /** loja escolhida; null = todas as lojas */
  current: AdminStore | null;
  /** pode escolher "Todas as lojas" */
  canAll: boolean;
  /** há mais de uma loja para escolher (mostra o seletor e a coluna "Loja" nas listas) */
  multi: boolean;
};

export const getStoreScope = cache(async (userId: string): Promise<StoreScope> => {
  const db = createServiceClient();
  const [{ data: rows }, { data: me }, { data: access }] = await Promise.all([
    db.from("stores").select("id, name, city, state, active, is_default").order("sort_order").order("name"),
    db.from("staff_users").select("all_stores, role:roles(is_superadmin)").eq("user_id", userId).maybeSingle(),
    db.from("staff_store_access").select("store_id").eq("user_id", userId),
  ]);

  const all = (rows ?? []) as AdminStore[];
  const role = (me as unknown as { all_stores: boolean; role: { is_superadmin: boolean } | null } | null);
  const canAll = !!role && (role.all_stores || !!role.role?.is_superadmin);
  const allowedIds = new Set((access ?? []).map((a) => a.store_id));
  const stores = canAll ? all : all.filter((s) => allowedIds.has(s.id));

  const saved = (await cookies()).get(STORE_COOKIE)?.value;
  let current: AdminStore | null;
  if (saved && saved !== ALL_STORES && stores.some((s) => s.id === saved)) current = stores.find((s) => s.id === saved)!;
  else if (canAll && (saved === ALL_STORES || !saved)) current = null;
  else current = stores[0] ?? null;
  // uma loja só: é sempre ela (não existe "todas" para escolher)
  if (stores.length === 1) current = stores[0];

  return { stores, current, canAll, multi: stores.length > 1 };
});
