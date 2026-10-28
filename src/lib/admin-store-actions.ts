"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { ALL_STORES, STORE_COOKIE, getStoreScope } from "@/lib/admin-store";

/** Seletor de loja do painel: grava a escolha no aparelho e volta para a mesma tela. */
export async function setAdminStore(fd: FormData) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");

  const value = String(fd.get("store") ?? "");
  const next = String(fd.get("next") ?? "/admin");
  // só volta para dentro do painel; telas de edição de um item (/admin/x/<id>) voltam para a lista
  const back = /^\/admin(\/[a-z-]+)?$/.test(next) ? next : next.startsWith("/admin/") ? `/admin/${next.split("/")[2]}` : "/admin";

  const scope = await getStoreScope(staff.user_id);
  const ok = value === ALL_STORES ? scope.canAll : scope.stores.some((s) => s.id === value);
  if (ok) {
    (await cookies()).set(STORE_COOKIE, value, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
    });
  }
  redirect(back);
}
