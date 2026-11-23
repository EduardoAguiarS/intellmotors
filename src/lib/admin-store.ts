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

/**
 * Lojas para filtrar as listas do painel. Vale SEMPRE, com ou sem seletor na tela:
 *   - loja escolhida (ou a única que a pessoa tem) → [ela]
 *   - "Todas as lojas" de quem vê todas → null (sem filtro)
 *   - quem vê só algumas e não escolheu → as lojas dela
 * Não depende só do RLS: no banco, quem é da equipe e também compra vê os próprios pedidos de qualquer
 * loja (como cliente), e esses não devem aparecer nas listas do painel.
 */
export function storeFilterIds(scope: StoreScope): string[] | null {
  if (scope.current) return [scope.current.id];
  if (scope.canAll) return null;
  return scope.stores.map((s) => s.id);
}

/**
 * Lojas para a tela Clientes (e exportação): como `storeFilterIds`, mas quem vê a rede toda numa rede de UMA loja
 * não filtra (assim continua vendo quem se cadastrou e nunca comprou, como antes do multiloja).
 */
export function customerStoreIds(scope: StoreScope): string[] | null {
  return scope.canAll && !scope.multi ? null : storeFilterIds(scope);
}

/** A pessoa pode ver/agir nesta loja? (mesma regra do can_store do banco) */
export function canSeeStore(scope: StoreScope, storeId: string | null | undefined): boolean {
  if (!storeId) return false;
  return scope.canAll || scope.stores.some((s) => s.id === storeId);
}

/**
 * Para ações do painel que usam a chave de serviço (passam por cima do RLS): confere a loja do registro.
 * Ex.: `if (!(await staffCanStore(staff.user_id, "orders", orderId))) back(...)`.
 */
export async function staffCanStore(
  userId: string,
  table: "orders" | "sale_release_requests" | "support_tickets" | "solar_quotes",
  id: string
): Promise<boolean> {
  const scope = await getStoreScope(userId);
  if (scope.canAll) return true;
  const { data } = await createServiceClient().from(table).select("store_id").eq("id", id).maybeSingle();
  return canSeeStore(scope, (data as { store_id: string } | null)?.store_id);
}

export type ScopedStock = {
  stock: number;
  reserved: number;
  /** disponível em cada loja que a pessoa vê, na ordem do seletor (só preenchido em "Todas as lojas") */
  byStore: { name: string; avail: number }[];
};

/** "Intell Presidente Venceslau" → "Presidente Venceslau" (etiquetas curtas) */
export const shortStoreName = (name: string) => name.replace(/^Intell\s+/i, "");

/**
 * Estoque das variações conforme a loja escolhida no painel (Produtos, edição do produto):
 *   - uma loja → o saldo dela; "Todas as lojas" → a soma das lojas, com o disponível de cada uma.
 * Variação sem linha na loja = saldo zero. Retorna null só para quem vê a rede toda numa rede de UMA loja (aí o
 * número da variação já é o dela). Quem é de uma loja só sempre usa o saldo dela (a variação espelha a principal).
 */
export async function stockForScope(scope: StoreScope, variantIds?: string[]): Promise<Map<string, ScopedStock> | null> {
  if (!scope.multi && scope.canAll) return null;
  const storeIds = storeFilterIds(scope);
  let q = createServiceClient().from("store_stock").select("variant_id, store_id, stock, reserved");
  if (storeIds) q = q.in("store_id", storeIds);
  if (variantIds) q = q.in("variant_id", variantIds);
  const { data } = await q;

  const rows = data ?? [];
  const ids = variantIds ?? [...new Set(rows.map((r) => r.variant_id))];
  const shown = scope.current ? [scope.current] : scope.stores;
  const map = new Map<string, ScopedStock>();
  for (const id of ids) {
    const mine = rows.filter((r) => r.variant_id === id);
    map.set(id, {
      stock: mine.reduce((n, r) => n + r.stock, 0),
      reserved: mine.reduce((n, r) => n + r.reserved, 0),
      byStore: scope.current
        ? []
        : shown.map((s) => {
            const r = mine.find((x) => x.store_id === s.id);
            return { name: shortStoreName(s.name), avail: r ? r.stock - r.reserved : 0 };
          }),
    });
  }
  return map;
}

/**
 * Loja onde a pessoa está trabalhando agora (venda manual, entrada de estoque):
 * a escolhida no seletor; em "Todas as lojas", a principal; sem principal entre as dela, a primeira.
 */
export function workingStore(scope: StoreScope): AdminStore | null {
  return scope.current ?? scope.stores.find((s) => s.is_default) ?? scope.stores[0] ?? null;
}
