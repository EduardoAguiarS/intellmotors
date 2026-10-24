"use server";

import { revalidatePath } from "next/cache";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/*
 * Ferramenta "Otimizar arquivos antigos": o navegador baixa cada arquivo, reduz, envia o novo
 * e chama a troca correspondente aqui (que aponta o cadastro para o novo e apaga o antigo).
 * Fotos otimizadas são .webp; vídeos otimizados têm "-o" no nome.
 */

async function staffCan(module: Parameters<typeof can>[1]) {
  const staff = await getStaff();
  return !!staff && can(staff, module, "write");
}

const isOptimizedVideo = (p: string) => /-o\.mp4$/i.test(p);
const isWebp = (p: string) => p.toLowerCase().endsWith(".webp");

export type OldMedia = {
  photos: { id: string; product_id: string; storage_path: string }[];
  banners: { id: string; image_path: string }[];
  productVideos: { product_id: string; path: string }[];
  popupVideo: string | null;
};

/** O que ainda não passou pela otimização (só o que o cargo pode alterar). */
export async function listMediaToOptimize(): Promise<{ ok: true; media: OldMedia } | { ok: false; error: string }> {
  const [canProducts, canContent] = await Promise.all([staffCan("products"), staffCan("content")]);
  if (!canProducts && !canContent) return { ok: false, error: "Seu cargo não pode alterar produtos nem a página inicial." };
  const supabase = await createClient();

  const media: OldMedia = { photos: [], banners: [], productVideos: [], popupVideo: null };
  if (canProducts) {
    const [{ data: imgs }, { data: vids }] = await Promise.all([
      supabase.from("product_images").select("id, product_id, storage_path"),
      supabase.from("products").select("id, video_path").not("video_path", "is", null),
    ]);
    media.photos = (imgs ?? []).filter((i) => !isWebp(i.storage_path));
    media.productVideos = (vids ?? [])
      .filter((v): v is { id: string; video_path: string } => !!v.video_path && !isOptimizedVideo(v.video_path))
      .map((v) => ({ product_id: v.id, path: v.video_path }));
  }
  if (canContent) {
    const [{ data: banners }, { data: popup }] = await Promise.all([
      supabase.from("banners").select("id, image_path"),
      supabase.from("home_popup").select("media_path, media_type").eq("id", 1).maybeSingle(),
    ]);
    media.banners = (banners ?? []).filter((b) => !isWebp(b.image_path));
    if (popup?.media_type === "video" && popup.media_path && !isOptimizedVideo(popup.media_path)) media.popupVideo = popup.media_path;
  }
  return { ok: true, media };
}

/** Foto de produto: aponta para o arquivo novo e apaga o antigo. */
export async function swapImageFile(imageId: string, newPath: string) {
  if (!(await staffCan("products"))) return { ok: false as const, error: "Sem permissão." };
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

/** Banner da home: idem. */
export async function swapBannerFile(bannerId: string, newPath: string) {
  if (!(await staffCan("content"))) return { ok: false as const, error: "Sem permissão." };
  if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(newPath)) return { ok: false as const, error: "Caminho inválido." };
  const supabase = await createClient();
  const { data: b } = await supabase.from("banners").select("image_path").eq("id", bannerId).maybeSingle();
  if (!b) return { ok: false as const, error: "Banner não encontrado." };

  const { error } = await supabase.from("banners").update({ image_path: newPath }).eq("id", bannerId);
  if (error) {
    await supabase.storage.from("banners").remove([newPath]);
    return { ok: false as const, error: error.message };
  }
  await supabase.storage.from("banners").remove([b.image_path]);
  return { ok: true as const };
}

/** Vídeo da janela de abertura. Não muda a "versão" da janela: quem já viu não vê de novo. */
export async function swapPopupVideo(newPath: string) {
  if (!(await staffCan("content"))) return { ok: false as const, error: "Sem permissão." };
  if (!/^popup\/[a-z0-9-]+\.[a-z0-9]+$/.test(newPath)) return { ok: false as const, error: "Caminho inválido." };
  const supabase = await createClient();
  const { data: p } = await supabase.from("home_popup").select("media_path").eq("id", 1).maybeSingle();

  const { error } = await supabase.from("home_popup").update({ media_path: newPath, media_type: "video" }).eq("id", 1);
  if (error) {
    await supabase.storage.from("banners").remove([newPath]);
    return { ok: false as const, error: error.message };
  }
  if (p?.media_path && p.media_path !== newPath) await supabase.storage.from("banners").remove([p.media_path]);
  return { ok: true as const };
}

/** Atualiza a loja e o painel depois do lote. */
export async function finishOptimize() {
  revalidatePath("/", "layout");
}
