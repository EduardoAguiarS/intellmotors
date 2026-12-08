"use server";

import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { reportAppError } from "@/lib/app-errors";

/** Manda um alerta de teste para os Superadmins (confere se o aviso chega no celular). */
export async function sendTestAlert() {
  const me = await getStaff();
  if (!me || !can(me, "settings", "write")) redirect("/admin");
  await reportAppError("teste", "/admin/erros", `Alerta de teste enviado por ${me.display_name ?? "equipe"} às ${new Date().toLocaleTimeString("pt-BR")}`, null, true);
  redirect(`/admin/erros?ok=${encodeURIComponent("Alerta de teste enviado aos Superadmins. Confira o celular.")}`);
}
