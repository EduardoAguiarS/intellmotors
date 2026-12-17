"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { TOGGLABLE_NAV, menuKey } from "@/lib/admin-nav";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const PATH = "/admin/config/menu";

function back(kind: "ok" | "erro", msg: string): never {
  redirect(`${PATH}?${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Salva o menu do painel (0082). Cada item que pode ser desligado vem como caixa "on_<chave>"; o que não vier marcado
 * fica desligado. Itens fixos (Painel, Configurações, Equipe…) nunca entram na lista, mesmo que alguém mande.
 */
export async function saveMenu(fd: FormData) {
  const staff = await getStaff();
  if (!staff?.role.is_superadmin) back("erro", "Só o Superadmin pode mudar o menu do painel.");

  const hidden = [...new Set(TOGGLABLE_NAV.map(menuKey))].filter((k) => fd.get(`on_${k}`) !== "on").sort();

  const supabase = await createClient();
  const { error } = await supabase.from("store_settings").update({ hidden_menu: hidden, updated_by: staff.user_id }).eq("id", 1);
  if (error) back("erro", `Erro ao salvar: ${error.message}`);

  await createServiceClient().from("audit_log").insert({
    actor: staff.user_id,
    action: "settings.menu",
    entity: "store_settings",
    entity_id: "1",
    data: { hidden_menu: hidden },
  });

  revalidatePath("/admin", "layout");
  back("ok", hidden.length ? `Menu salvo. ${hidden.length} item(ns) escondido(s) do painel.` : "Menu salvo. Todos os itens estão ligados.");
}
