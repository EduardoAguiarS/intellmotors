"use server";
import { getAdminAreaCookie } from "@/lib/admin-area-server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const PATH = "/admin/home";

function fail(msg: string, editId?: string | null): never {
  redirect(`${PATH}?${editId ? `editar=${editId}&` : ""}erro=${encodeURIComponent(msg)}`);
}

async function guard(editId?: string | null) {
  const staff = await getStaff();
  if (!staff || !can(staff, "content", "write")) fail("Seu cargo não pode alterar a página inicial.", editId);
  return staff;
}

function refresh() {
  revalidatePath("/");
  revalidatePath(PATH);
  revalidatePath("/admin/produtos", "layout");
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Endereço da própria loja ("/catalogo?...") ou link completo http(s). */
function readLink(fd: FormData, editId: string | null) {
  const raw = text(fd, "link");
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try {
    const u = new URL(raw);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {
    /* cai no erro abaixo */
  }
  fail("Link: use um endereço da loja (ex.: /catalogo?categoria=motos-eletricas) ou um link completo começando com https://.", editId);
}

/* ---------- banners ---------- */

export async function saveBanner(id: string | null, fd: FormData) {
  await guard(id);
  const image_path = text(fd, "image_path");
  if (!image_path) fail("Envie a imagem do banner.", id);
  if (!/^[a-z0-9-]+\.[a-z0-9]+$/i.test(image_path)) fail("Imagem inválida. Envie de novo.", id);
  const mobile_image_path = text(fd, "mobile_image_path") || null;
  if (mobile_image_path && !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(mobile_image_path)) fail("Imagem de celular inválida. Envie de novo.", id);

  const values = {
    image_path,
    mobile_image_path,
    title: text(fd, "title").slice(0, 80) || null,
    subtitle: text(fd, "subtitle").slice(0, 160) || null,
    link: readLink(fd, id),
    active: fd.get("active") === "on",
    area: ["solar", "todas"].includes(text(fd, "area")) ? text(fd, "area") : "mobilidade",
  };

  const supabase = await createClient();
  if (id) {
    const { data: old } = await supabase.from("banners").select("image_path, mobile_image_path").eq("id", id).maybeSingle();
    if (!old) fail("Banner não encontrado.");
    const { error } = await supabase.from("banners").update(values).eq("id", id);
    if (error) fail(error.message, id);
    // trocou (ou tirou) alguma imagem: apaga a antiga do Storage
    const gone = [
      old.image_path !== image_path ? old.image_path : null,
      old.mobile_image_path && old.mobile_image_path !== mobile_image_path ? old.mobile_image_path : null,
    ].filter((p): p is string => !!p);
    if (gone.length) await supabase.storage.from("banners").remove(gone);
  } else {
    const { data: last } = await supabase.from("banners").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const { error } = await supabase.from("banners").insert({ ...values, sort_order: (last?.sort_order ?? 0) + 10 });
    if (error) fail(error.message);
  }

  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent(id ? "Banner salvo." : "Banner criado.")}`);
}

export async function moveBanner(id: string, dir: "up" | "down") {
  await guard();
  const supabase = await createClient();
  const { data } = await supabase.from("banners").select("id, sort_order, area").order("sort_order");
  const list = data ?? [];
  const i = list.findIndex((b) => b.id === id);
  // painel por área (ROADMAP A4): troca com o vizinho que aparece na mesma tela (a área escolhida e os de "todas")
  const area = await getAdminAreaCookie();
  const shown = (a: string | null) => !area || area === "geral" || a === "todas" || a === area;
  const step = dir === "up" ? -1 : 1;
  let j = i + step;
  while (j >= 0 && j < list.length && !shown(list[j].area)) j += step;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((b, k) => supabase.from("banners").update({ sort_order: (k + 1) * 10 }).eq("id", b.id)));
  refresh();
}

export async function deleteBanner(id: string) {
  await guard(id);
  const supabase = await createClient();
  const { data: b } = await supabase.from("banners").select("image_path, mobile_image_path").eq("id", id).maybeSingle();
  if (!b) fail("Banner não encontrado.");
  const { error } = await supabase.from("banners").delete().eq("id", id);
  if (error) fail(error.message, id);
  await supabase.storage.from("banners").remove([b.image_path, b.mobile_image_path].filter((p): p is string => !!p));
  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent("Banner excluído.")}`);
}

/* ---------- janela ao abrir o site (story / reels) ---------- */

export async function savePopup(fd: FormData) {
  const staff = await guard();
  const media_path = text(fd, "media_path") || null;
  const media_type = text(fd, "media_type") || null;
  if (media_path && !/^popup\/[a-z0-9-]+\.[a-z0-9]+$/.test(media_path)) fail("Arquivo da janela inválido. Envie de novo.");
  if (media_path && media_type !== "image" && media_type !== "video") fail("Tipo de arquivo da janela inválido.");
  const active = fd.get("active") === "on";
  if (active && !media_path) fail("Para ligar a janela, envie uma imagem ou um vídeo.");

  const ctaText = text(fd, "cta_text").slice(0, 40) || null;
  const rawLink = text(fd, "cta_link");
  let cta_link: string | null = null;
  if (rawLink) {
    if (rawLink.startsWith("/") && !rawLink.startsWith("//")) cta_link = rawLink;
    else {
      try {
        const u = new URL(rawLink);
        if (u.protocol === "https:" || u.protocol === "http:") cta_link = u.toString();
      } catch {
        /* cai no erro abaixo */
      }
    }
    if (!cta_link) fail("Link do botão: use um endereço da loja (ex.: /produto/nome) ou um link começando com https://.");
  }

  // link do post no Instagram (opcional): só aceita instagram.com
  const rawIg = text(fd, "instagram_url");
  let instagram_url: string | null = null;
  if (rawIg) {
    try {
      const u = new URL(rawIg.startsWith("http") ? rawIg : `https://${rawIg}`);
      if (/(^|\.)instagram\.com$/i.test(u.hostname)) instagram_url = `https://www.instagram.com${u.pathname}`;
    } catch {
      /* cai no erro abaixo */
    }
    if (!instagram_url) fail("Link do Instagram: cole o endereço do post (ex.: https://www.instagram.com/reel/…).");
  }

  const supabase = await createClient();
  const { data: before } = await supabase.from("home_popup").select("media_path").eq("id", 1).maybeSingle();
  const { error } = await supabase
    .from("home_popup")
    .update({
      active,
      media_path,
      media_type: media_path ? media_type : null,
      cta_text: ctaText,
      cta_link,
      allow_reply: fd.get("allow_reply") === "on",
      instagram_url,
      updated_at: new Date().toISOString(), // nova versão: volta a aparecer para quem já viu
      updated_by: staff.user_id,
    })
    .eq("id", 1);
  if (error) fail(error.message);
  if (before?.media_path && before.media_path !== media_path) await supabase.storage.from("banners").remove([before.media_path]);

  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent(active ? "Janela salva e ligada." : "Janela salva (desligada).")}#janela`);
}

/* ---------- destaques ---------- */

export async function addFeatured(fd: FormData) {
  await guard();
  const productId = text(fd, "product_id");
  if (!productId) fail("Escolha um produto para destacar.");
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("featured_products")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from("featured_products")
    .upsert({ product_id: productId, sort_order: (last?.sort_order ?? 0) + 10 }, { onConflict: "product_id", ignoreDuplicates: true });
  if (error) fail(error.message);
  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent("Produto adicionado aos destaques.")}#destaques`);
}

export async function moveFeatured(productId: string, dir: "up" | "down") {
  await guard();
  const supabase = await createClient();
  const { data } = await supabase
    .from("featured_products")
    .select("product_id, sort_order, product:products(category:categories(area))")
    .order("sort_order");
  const list = (data ?? []) as unknown as { product_id: string; product: { category: { area: string | null } | null } | null }[];
  const i = list.findIndex((f) => f.product_id === productId);
  // por área (como nos banners): troca com o vizinho que aparece na mesma tela
  const area = await getAdminAreaCookie();
  const shown = (f: (typeof list)[number]) =>
    !area || area === "geral" || (f.product?.category?.area === "solar" ? "solar" : "mobilidade") === area;
  const step = dir === "up" ? -1 : 1;
  let j = i + step;
  while (j >= 0 && j < list.length && !shown(list[j])) j += step;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(
    list.map((f, k) => supabase.from("featured_products").update({ sort_order: (k + 1) * 10 }).eq("product_id", f.product_id))
  );
  refresh();
}

export async function removeFeatured(productId: string) {
  await guard();
  const supabase = await createClient();
  const { error } = await supabase.from("featured_products").delete().eq("product_id", productId);
  if (error) fail(error.message);
  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent("Produto removido dos destaques.")}#destaques`);
}
