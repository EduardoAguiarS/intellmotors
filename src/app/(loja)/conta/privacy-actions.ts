"use server";

import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { anonymizeAccount, openOrders } from "@/lib/account-deletion";

/* Minha conta → Privacidade (LGPD · ROADMAP F1): ofertas liga/desliga e excluir a conta. */

const back = (k: "ok" | "erro", msg: string): never => redirect(`/conta?${k}=${encodeURIComponent(msg)}#privacidade`);

export async function setMarketing(fd: FormData) {
  const user = await getUser();
  if (!user) redirect("/entrar?next=/conta");
  const on = fd.get("on") === "1";
  const { error } = await createServiceClient()
    .from("profiles")
    .update({ marketing_opt_in: on, marketing_opt_in_at: new Date().toISOString() })
    .eq("id", user.id);
  if (error) back("erro", "Não foi possível salvar. Tente de novo.");
  back("ok", on ? "Pronto: você vai receber ofertas e novidades." : "Pronto: você não vai mais receber ofertas.");
}

export async function deleteAccount(fd: FormData) {
  const user = await getUser();
  if (!user) redirect("/entrar?next=/conta");
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "EXCLUIR") back("erro", "Para excluir, digite EXCLUIR no campo de confirmação.");

  const db = createServiceClient();
  const { data: staff } = await db.from("staff_users").select("user_id").eq("user_id", user.id).maybeSingle();
  if (staff) back("erro", "Contas da equipe não podem ser excluídas por aqui. Fale com um superadmin.");

  const abertos = await openOrders(db, user.id);
  if (abertos.length)
    back(
      "erro",
      abertos.length > 1
        ? `Você tem pedidos em andamento (${abertos.map((o) => `#${o.number}`).join(", ")}). A conta pode ser excluída quando todos forem entregues, retirados ou cancelados.`
        : `Você tem um pedido em andamento (#${abertos[0].number}). A conta pode ser excluída quando ele for entregue, retirado ou cancelado.`,
    );

  try {
    await anonymizeAccount(db, user.id);
  } catch (e) {
    console.error(e);
    back("erro", "Não foi possível excluir a conta agora. Tente de novo ou fale com a loja.");
  }
  await (await createClient()).auth.signOut();
  redirect(`/entrar?ok=${encodeURIComponent("Sua conta foi excluída. Obrigado por ter sido nosso cliente.")}`);
}
