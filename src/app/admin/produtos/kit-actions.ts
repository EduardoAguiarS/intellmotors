"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { KIT_UNITS } from "@/lib/kit";
import { recomputeKitSpecs } from "@/lib/kit-server";

/* Composição do kit (ROADMAP B2): adicionar, mudar quantidade e tirar peças. A ficha do kit é recalculada a cada mudança. */

function back(kitId: string, key: "ok" | "erro", msg: string): never {
  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/", "layout");
  redirect("/admin/produtos/" + kitId + "?" + key + "=" + encodeURIComponent(msg) + "#composicao");
}

async function guard(kitId: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "products", "write")) back(kitId, "erro", "Seu cargo não tem permissão para editar produtos.");
}

function readQty(fd: FormData) {
  const n = Number(String(fd.get("quantity") ?? "").trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 10000 ? Math.round(n * 100) / 100 : null;
}

function readUnit(fd: FormData) {
  const u = String(fd.get("unit") ?? "un");
  return KIT_UNITS.some((x) => x.id === u) ? u : "un";
}

/** Adiciona a peça ao kit ou muda a quantidade e a unidade (se ela já estiver no kit). */
export async function saveKitItem(kitId: string, fd: FormData) {
  await guard(kitId);
  const partId = String(fd.get("part_id") ?? "");
  const quantity = readQty(fd);
  if (!partId) back(kitId, "erro", "Escolha a peça.");
  if (quantity === null) back(kitId, "erro", "Quantidade: use um número maior que zero (ex.: 4 ou 25,5).");
  const supabase = await createClient();
  const { error } = await supabase.from("kit_items").upsert({ kit_id: kitId, part_id: partId, quantity, unit: readUnit(fd) });
  if (error) back(kitId, "erro", error.code === "23514" ? "Quantidade ou peça inválida." : error.message);
  await recomputeKitSpecs(supabase, kitId);
  back(kitId, "ok", "Composição do kit salva. A ficha foi recalculada.");
}

export async function removeKitItem(kitId: string, partId: string) {
  await guard(kitId);
  const supabase = await createClient();
  const { error } = await supabase.from("kit_items").delete().eq("kit_id", kitId).eq("part_id", partId);
  if (error) back(kitId, "erro", error.message);
  await recomputeKitSpecs(supabase, kitId);
  back(kitId, "ok", "Peça tirada do kit.");
}
