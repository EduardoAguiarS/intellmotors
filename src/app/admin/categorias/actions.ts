"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const PATH = "/admin/categorias";

function fail(msg: string, editId?: string | null): never {
  redirect(`${PATH}?${editId ? `editar=${editId}&` : ""}erro=${encodeURIComponent(msg)}`);
}

async function guard(editId?: string | null) {
  const staff = await getStaff();
  if (!staff || !can(staff, "products", "write")) fail("Seu cargo não pode alterar categorias.", editId);
  return staff;
}

function refresh() {
  revalidatePath("/", "layout");
  revalidatePath(PATH);
}

export async function saveCategory(id: string | null, fd: FormData) {
  await guard(id);
  const name = String(fd.get("name") ?? "").trim();
  if (!name) fail("Informe o nome da categoria.", id);
  const slug = slugify(String(fd.get("slug") ?? "").trim() || name);
  const order = Number(String(fd.get("sort_order") ?? "0"));
  const values = {
    name,
    slug,
    icon: String(fd.get("icon") ?? "").trim().slice(0, 8) || null,
    description: String(fd.get("description") ?? "").trim() || null,
    sort_order: Number.isFinite(order) ? Math.round(order) : 0,
    active: fd.get("active") === "on",
    area: String(fd.get("area") ?? "") === "solar" ? "solar" : "mobilidade",
    site_visible: fd.get("site_visible") === "on",
  };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("categories").update(values).eq("id", id)
    : await supabase.from("categories").insert(values);
  if (error) fail(error.code === "23505" ? "Já existe uma categoria com esse endereço (slug)." : error.message, id);

  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent(`Categoria "${name}" salva.`)}`);
}

/** Sobe ou desce uma posição na ordem do menu da loja. */
export async function moveCategory(id: string, dir: "up" | "down") {
  await guard();
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, sort_order, area").order("sort_order").order("name");
  const list = data ?? [];
  const i = list.findIndex((c) => c.id === id);
  // painel por área (ROADMAP A4): troca com a vizinha da MESMA área (a tela mostra uma área por vez)
  const step = dir === "up" ? -1 : 1;
  let j = i + step;
  while (j >= 0 && j < list.length && (list[j].area === "solar") !== (list[i]?.area === "solar")) j += step;
  if (i < 0 || j < 0 || j >= list.length) return;
  // renumera tudo (10, 20, 30…) já trocando os dois de lugar
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((c, k) => supabase.from("categories").update({ sort_order: (k + 1) * 10 }).eq("id", c.id)));
  refresh();
}

export async function deleteCategory(id: string) {
  await guard();
  const supabase = await createClient();
  const { count } = await supabase.from("products").select("*", { count: "exact", head: true }).eq("category_id", id);
  if (count) fail(`Esta categoria tem ${count} produto(s). Mova-os para outra categoria ou desative a categoria.`);
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) fail(error.code === "23503" ? "Categoria em uso (por produtos ou cupons). Desative em vez de excluir." : error.message);
  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent("Categoria excluída.")}`);
}
