import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { SpecialAction } from "@/lib/permissions";

export type Staff = {
  user_id: string;
  display_name: string | null;
  role: { name: string; is_superadmin: boolean };
  permissions: Set<string>; // "module:action"
};

/** Usuário logado (ou null), a partir do JWT validado localmente. Cacheado por request. */
export const getUser = cache(async (): Promise<{ id: string; email: string | null } | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: (claims.email as string | undefined) ?? null };
});

/** Operador do CMS com cargo e permissões, ou null se não for da equipe. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const user = await getUser();
  if (!user) return null;
  const supabase = await createClient();

  const { data: staff } = await supabase
    .from("staff_users")
    .select("user_id, display_name, active, role:roles(name, is_superadmin, role_permissions(module, action))")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();

  if (!staff?.role) return null;
  const role = Array.isArray(staff.role) ? staff.role[0] : staff.role;
  const permissions = new Set<string>(
    (role.role_permissions ?? []).map((p: { module: string; action: string }) => `${p.module}:${p.action}`)
  );
  return {
    user_id: staff.user_id,
    display_name: staff.display_name,
    role: { name: role.name, is_superadmin: role.is_superadmin },
    permissions,
  };
});

export function can(staff: Staff | null, module: string, action: "read" | "write" | SpecialAction) {
  if (!staff) return false;
  return staff.role.is_superadmin || staff.permissions.has(`${module}:${action}`);
}

/** Para páginas do CMS: sem cargo volta para a loja; sem permissão no módulo volta para o painel. */
export async function requirePermission(module: string, action: "read" | "write") {
  const staff = await getStaff();
  if (!staff) redirect("/");
  if (!can(staff, module, action)) redirect("/admin");
  return staff;
}
