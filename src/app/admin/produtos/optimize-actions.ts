"use server";

import { revalidatePath } from "next/cache";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function allowed() {
  const staff = await getStaff();
  return !!staff && can(staff, "products", "write");
}

/** Fotos de produto que ainda não passaram pela otimização (as otimizadas são .webp). */
export async function listImagesToOptimize() {
  if (!(await allowed())) return { ok: false as const, error: "Seu cargo não pode alterar produtos." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("product_images").select("id, product_id, storage_path");
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const, images: (data ?? []).filter((i) => !i.storage_path.toLowerCase().endsWith(".webp")) };
}

/** Aponta a foto para o arquivo novo (já otimizado e enviado) e apaga o antigo do Storage. */
export async function swapImageFile(imageId: string, newPath: string) {
  if (!(await allowed())) return { ok: false as const, error: "Sem permissão." };
  const supabase = await createClient();
  const { data: img } = await supabase.from("product_images").select("id, product_id, storage_path").eq("id", imageId).maybeSingle();
  if (!img) return { ok: false as const, error: "Foto não encontrada." };
  if (!newPath.startsWith(`${img.product_id}/`) || newPath.includes("..")) return { ok: false as const, error: "Caminho inválido." };

  const { error } = await supabase.from("product_images").update({ storage_path: newPath }).eq("id", imageId);
  if (error) {
    await supabase.storage.from("products").remove([newPath]); // não deixa arquivo solto
    return { ok: false as const, error: error.message };
  }
  await supabase.storage.from("products").remove([img.storage_path]);
  return { ok: true as const };
}

/** Atualiza a loja e o painel depois do lote. */
export async function finishOptimize() {
  revalidatePath("/", "layout");
}
