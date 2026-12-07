/**
 * Vendedor da venda e responsável do orçamento (0066, decisões de 05/12/2026). Só servidor (chave de serviço):
 * chame depois de conferir o cargo.
 */
import { can, type Staff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";

export type Seller = { user_id: string; name: string };

/** Venda entregue, cancelada ou expirada: só o gestor troca o vendedor. */
export const ORDER_FINAL_STATUSES: readonly string[] = ["delivered", "cancelled", "expired"];

type StaffRow = {
  user_id: string;
  display_name: string | null;
  all_stores: boolean | null;
  role: { is_superadmin: boolean } | { is_superadmin: boolean }[] | null;
};

/** Pessoas ativas da equipe que atendem a loja (todas as lojas, superadmin ou acesso a ela), em ordem de nome. */
export async function sellersOf(storeId: string): Promise<Seller[]> {
  if (!storeId) return [];
  const sb = createServiceClient();
  const [{ data: staff }, { data: access }] = await Promise.all([
    sb.from("staff_users").select("user_id, display_name, all_stores, role:roles(is_superadmin)").eq("active", true),
    sb.from("staff_store_access").select("user_id").eq("store_id", storeId),
  ]);
  const withStore = new Set((access ?? []).map((a) => a.user_id));
  return ((staff ?? []) as unknown as StaffRow[])
    .filter((s) => {
      const role = Array.isArray(s.role) ? s.role[0] : s.role;
      return !!s.all_stores || !!role?.is_superadmin || withStore.has(s.user_id);
    })
    .map((s) => ({ user_id: s.user_id, name: s.display_name?.trim() || "Sem nome" }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

/**
 * Pode atribuir ou trocar o vendedor desta venda?
 * Gestor ("Atribuir e trocar o vendedor de qualquer venda"): sempre. "Trocar o vendedor de venda manual em andamento":
 * só venda manual ainda não entregue, cancelada ou expirada. Compra do site: só o gestor.
 */
export function canChangeSeller(staff: Staff, o: { channel: string; status: string }) {
  if (can(staff, "orders", "assign_seller")) return true;
  return o.channel === "manual" && !ORDER_FINAL_STATUSES.includes(o.status) && can(staff, "orders", "change_seller");
}
