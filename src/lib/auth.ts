import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Staff = {
  user_id: string;
  display_name: string | null;
  role: { name: string; is_superadmin: boolean };
  permissions: Set<string>; // "module:action"
};

/** Usuário logado (ou null). Cacheado por request. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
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

export function can(staff: Staff | null, module: string, action: "read" | "write") {
  if (!staff) return false;
  return staff.role.is_superadmin || staff.permissions.has(`${module}:${action}`);
}
