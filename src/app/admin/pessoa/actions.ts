"use server";

import { can, getStaff } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { createServiceClient } from "@/lib/supabase/server";

export type PersonCard = {
  kind: "equipe" | "cliente";
  name: string;
  role?: string | null;
  active?: boolean;
  stores?: string;
  since?: string | null;
  email?: string | null;
  whatsapp?: string | null;
};

/**
 * Cartão de uma pessoa: o que aparece ao clicar num nome no painel (07/12/2026).
 * Só para quem é da equipe. Equipe: cargo, lojas, e-mail, WhatsApp e desde quando. Cliente: o nome; contato só para
 * quem vê Clientes. Nunca mostra números de venda, meta ou comissão (sigilo, decisões de 05/12).
 */
export async function getPersonCard(userId: string): Promise<PersonCard | null> {
  const me = await getStaff();
  if (!me || !/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const db = createServiceClient();
  const [{ data: st }, { data: prof }, { data: acc }] = await Promise.all([
    db.from("staff_users").select("display_name, active, all_stores, created_at, role:roles(name, is_superadmin)").eq("user_id", userId).maybeSingle(),
    db.from("profiles").select("full_name, whatsapp").eq("id", userId).maybeSingle(),
    db.from("staff_store_access").select("store:stores(name)").eq("user_id", userId),
  ]);
  const emailOf = async () => (await db.auth.admin.getUserById(userId)).data?.user?.email ?? null;

  if (st) {
    const rawRole = st.role as unknown as { name: string; is_superadmin: boolean } | { name: string; is_superadmin: boolean }[] | null;
    const role = Array.isArray(rawRole) ? rawRole[0] : rawRole;
    const storeNames = ((acc ?? []) as unknown as { store: { name: string } | null }[]).map((a) => a.store?.name).filter(Boolean);
    return {
      kind: "equipe",
      name: st.display_name || prof?.full_name || "Sem nome",
      role: role?.name ?? null,
      active: st.active !== false,
      stores: st.all_stores || role?.is_superadmin ? "Todas as lojas" : storeNames.join(", ") || "Nenhuma loja",
      since: st.created_at ? fmtDate(st.created_at) : null,
      email: await emailOf(),
      whatsapp: prof?.whatsapp ?? null,
    };
  }
  if (!prof) return null;
  const contact = can(me, "customers", "read");
  return {
    kind: "cliente",
    name: prof.full_name || "Cliente sem nome",
    email: contact ? await emailOf() : null,
    whatsapp: contact ? prof.whatsapp : null,
  };
}
