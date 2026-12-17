"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, getStaff } from "@/lib/auth";
import { parseBRL, parseIntField, slugify } from "@/lib/format";
import { ALL_SPECS, MAX_IMAGES } from "@/lib/products";
import { PART_SPECS, isPartKind } from "@/lib/kit";
import { recomputeKitsFor } from "@/lib/kit-server";

/* ---------- helpers ---------- */

function fail(path: string, msg: string): never {
  redirect(`${path}?erro=${encodeURIComponent(msg)}`);
}

function done(path: string, msg: string): never {
  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/");
  redirect(`${path}?ok=${encodeURIComponent(msg)}`);
}

async function guard(path: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "products", "write")) fail(path, "Seu cargo não tem permissão para editar produtos.");
  return staff;
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function readSpecs(fd: FormData) {
  const specs: Record<string, string | number> = {};
  for (const s of ALL_SPECS) {
    const raw = text(fd, `spec_${s.key}`);
    if (!raw) continue;
    if (s.type === "number") {
      const n = Number(raw.replace(",", "."));
      if (Number.isFinite(n)) specs[s.key] = n;
    } else {
      specs[s.key] = raw;
    }
  }
  // peça (categoria fora do site, ROADMAP B2): o tipo e a ficha daquele tipo (lib/kit)
  const kind = text(fd, "spec_tipo_peca");
  if (isPartKind(kind)) {
    specs.tipo_peca = kind;
    for (const s of PART_SPECS[kind]) {
      const raw = text(fd, "spec_" + s.key);
      if (!raw) continue;
      if (s.type === "number") {
        const n = Number(raw.replace(",", "."));
        if (Number.isFinite(n)) specs[s.key] = n;
      } else specs[s.key] = raw;
    }
  }
  return specs;
}

/** Campo opcional numérico: vazio = null (usa o padrão da loja). */
function optionalNumber(fd: FormData, key: string, path: string, label: string, min: number, max: number, integer: boolean) {
  const raw = text(fd, key).replace("%", "").replace(",", ".");
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n)))
    fail(path, `${label}: use ${integer ? "um número inteiro" : "um número"} entre ${min} e ${max}, ou deixe em branco.`);
  return n;
}

function readPaymentOverrides(fd: FormData, path: string) {
  const pix_discount_pct = optionalNumber(fd, "pix_discount_pct", path, "Desconto no Pix", 0, 50, false);
  const max_installments = optionalNumber(fd, "max_installments", path, "Parcelas máx.", 1, 24, true);
  const interest_free_installments = optionalNumber(fd, "interest_free_installments", path, "Sem juros até", 1, 24, true);
  if (max_installments !== null && interest_free_installments !== null && interest_free_installments > max_installments)
    fail(path, "“Sem juros até” não pode ser maior que “Parcelas máx.”.");
  return { pix_discount_pct, max_installments, interest_free_installments };
}

function readShipping(fd: FormData, path: string) {
  const extra = parseBRL(fd.get("shipping_extra"));
  if (extra !== null && (Number.isNaN(extra) || extra < 0)) fail(path, "Acréscimo de entrega: informe um valor em reais (ex.: 50,00) ou deixe em branco.");
  return { free_shipping: fd.get("free_shipping") === "on", shipping_extra_cents: extra ?? 0 };
}

function readProduct(fd: FormData, path: string) {
  const name = text(fd, "name");
  const category_id = text(fd, "category_id");
  if (!name) fail(path, "Informe o nome do produto.");
  if (!category_id) fail(path, "Escolha uma categoria.");
  const slug = slugify(text(fd, "slug") || name);
  if (!slug) fail(path, "Não foi possível gerar o endereço (slug) a partir do nome.");
  return {
    name,
    slug,
    category_id,
    brand: text(fd, "brand") || null,
    description: text(fd, "description") || null,
    specs: readSpecs(fd),
    active: fd.get("active") === "on",
    binho_pick: fd.get("binho_pick") === "on",
    quote_only: fd.get("quote_only") === "on",
    binho_note: text(fd, "binho_note").slice(0, 280) || null,
    warranty: text(fd, "warranty").slice(0, 200) || null,
    ...readPaymentOverrides(fd, path),
    ...readShipping(fd, path),
  };
}

/*
 * Preço a definir (0078, 17/12/2026): preço em branco grava 0 = "a definir". O produto à venda no site não pode ter
 * variação ativa sem preço (o banco recusa com 'price_required'); kits "só orçamento" e peças fora do site podem.
 */
const PRICE_REQUIRED_MSG =
  "Produto no site precisa de preço em todas as variações ativas. Defina o preço, ou desative o produto (ou a variação) até ter o valor.";
const isPriceRequired = (e: { message?: string } | null | undefined) => /price_required/.test(e?.message ?? "");

function readVariant(fd: FormData, path: string) {
  const raw = parseBRL(fd.get("price"));
  if (raw !== null && (Number.isNaN(raw) || raw < 0)) fail(path, "Preço de tabela: use números como 4.990,00 (ou deixe em branco se ainda não sabe).");
  const price = raw ?? 0;
  const promo = parseBRL(fd.get("promo_price"));
  if (promo !== null && price === 0) fail(path, "Para usar preço promocional, informe antes o preço de tabela.");
  if (promo !== null && (Number.isNaN(promo) || promo <= 0 || promo >= price))
    fail(path, "O preço promocional precisa ser maior que zero e menor que o de tabela.");
  const min = parseIntField(fd.get("min_stock"), 1);
  if (Number.isNaN(min)) fail(path, "Estoque mínimo precisa ser um número inteiro.");
  const sku = text(fd, "sku").toUpperCase();
  return {
    name: text(fd, "variant_name") || "Padrão",
    sku: sku || null,
    price_cents: price,
    promo_price_cents: promo,
    min_stock: min,
  };
}

/** Estoque inicial e, opcional, o valor pago por unidade (vira o custo médio da loja, 0059). */
function readInitialStock(fd: FormData, path: string) {
  const qty = parseIntField(fd.get("initial_stock"), 0);
  if (Number.isNaN(qty)) fail(path, "Estoque inicial precisa ser um número inteiro.");
  const cost = parseBRL(fd.get("initial_cost"));
  if (cost != null && (Number.isNaN(cost) || cost < 0)) fail(path, "Valor pago: use números como 1.234,56.");
  return { qty, cost };
}

type Supa = Awaited<ReturnType<typeof createClient>>;

/** Estoque só muda por movimentação: o trigger do banco aplica no saldo. */
async function addInitialStock(supabase: Supa, variantId: string, qty: number, actor: string, cost: number | null = null) {
  if (qty <= 0) return null;
  const { error } = await supabase.from("inventory_movements").insert({
    variant_id: variantId,
    quantity: qty,
    reason: "entry",
    note: "Estoque inicial no cadastro",
    actor,
    unit_cost_cents: cost, // com valor pago, o produto já nasce com custo médio
  });
  return error;
}

/** Novo destaque entra no fim da lista (a ordem é ajustada em Home e destaques). */
async function setFeatured(supabase: Supa, productId: string, on: boolean) {
  if (!on) {
    await supabase.from("featured_products").delete().eq("product_id", productId);
    return;
  }
  const { data: last } = await supabase
    .from("featured_products")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  await supabase
    .from("featured_products")
    .upsert({ product_id: productId, sort_order: (last?.sort_order ?? 0) + 10 }, { onConflict: "product_id", ignoreDuplicates: true });
}

const skuOrMsg = (code: string | undefined, msg: string | undefined) =>
  code === "23505" ? "Esse SKU já está em uso por outra variação." : `Erro ao salvar variação: ${msg}`;

/* ---------- produto ---------- */

export async function createProduct(fd: FormData) {
  const path = "/admin/produtos/novo";
  const staff = await guard(path);
  const supabase = await createClient();
  const product = readProduct(fd, path);
  const variant = readVariant(fd, path);
  const stock = readInitialStock(fd, path);

  // sem preço: produto vendido no site nasce FORA do site (fica pendente até ter preço). Kit só orçamento e peça fora
  // do site podem ficar ativos sem preço (0078).
  let heldBack = false;
  if (variant.price_cents === 0 && product.active && !product.quote_only) {
    const { data: cat } = await supabase.from("categories").select("site_visible").eq("id", product.category_id).maybeSingle();
    if (cat?.site_visible !== false) {
      product.active = false;
      heldBack = true;
    }
  }

  // slug único: tenta o gerado e, se já existir, acrescenta um sufixo curto
  let productId: string | null = null;
  let slug = product.slug;
  for (let i = 0; i < 4 && !productId; i++) {
    const { data, error } = await supabase.from("products").insert({ ...product, slug }).select("id").single();
    if (data) productId = data.id;
    else if (error?.code === "23505") slug = `${product.slug}-${Math.random().toString(36).slice(2, 6)}`;
    else fail(path, `Erro ao salvar produto: ${error?.message}`);
  }
  if (!productId) fail(path, "Não foi possível gerar um endereço único para o produto.");

  const { data: v, error: vErr } = await supabase
    .from("product_variants")
    .insert({ product_id: productId, ...variant })
    .select("id")
    .single();
  if (vErr || !v) {
    await supabase.from("products").delete().eq("id", productId);
    fail(path, skuOrMsg(vErr?.code, vErr?.message));
  }

  const stockErr = await addInitialStock(supabase, v.id, stock.qty, staff.user_id, stock.cost);
  await setFeatured(supabase, productId, fd.get("featured") === "on");

  const editPath = `/admin/produtos/${productId}`;
  if (stockErr) fail(editPath, `Produto criado, mas o estoque inicial não foi lançado: ${stockErr.message}`);
  done(
    editPath,
    heldBack
      ? "Produto criado fora do site, com preço a definir. Adicione as fotos; quando tiver o preço, defina aqui ou em Revisar preços e estoque e ative."
      : "Produto criado. Agora adicione as fotos."
  );
}

export async function updateProduct(productId: string, fd: FormData) {
  const path = `/admin/produtos/${productId}`;
  await guard(path);
  const supabase = await createClient();
  const product = readProduct(fd, path);

  const { error } = await supabase.from("products").update(product).eq("id", productId);
  if (error)
    fail(path, error.code === "23505" ? "Já existe outro produto com esse endereço (slug)." : isPriceRequired(error) ? PRICE_REQUIRED_MSG : error.message);

  await setFeatured(supabase, productId, fd.get("featured") === "on");
  // kit: refaz a ficha a partir das peças; peça: refaz a ficha dos kits que usam ela (ROADMAP B2)
  await recomputeKitsFor(supabase, productId);
  done(path, "Produto salvo.");
}

/* ---------- variações ---------- */

export async function addVariant(productId: string, fd: FormData) {
  const path = `/admin/produtos/${productId}`;
  const staff = await guard(path);
  const supabase = await createClient();
  const variant = readVariant(fd, path);
  const stock = readInitialStock(fd, path);

  const insert = (active?: boolean) =>
    supabase
      .from("product_variants")
      .insert({ product_id: productId, ...variant, ...(active === false ? { active } : {}) })
      .select("id")
      .single();
  let { data: v, error } = await insert();
  // sem preço num produto que está no site: entra desativada até ter preço (0078)
  let heldBack = false;
  if (isPriceRequired(error)) {
    ({ data: v, error } = await insert(false));
    heldBack = !error;
  }
  if (error || !v) fail(path, skuOrMsg(error?.code, error?.message));

  const stockErr = await addInitialStock(supabase, v.id, stock.qty, staff.user_id, stock.cost);
  if (stockErr) fail(path, `Variação criada, mas o estoque inicial não foi lançado: ${stockErr.message}`);
  done(
    path,
    heldBack
      ? `Variação "${variant.name}" adicionada desativada, com preço a definir. Ative quando tiver o preço.`
      : `Variação "${variant.name}" adicionada.`
  );
}

export async function updateVariant(productId: string, variantId: string, fd: FormData) {
  const path = `/admin/produtos/${productId}`;
  await guard(path);
  const supabase = await createClient();
  const variant = readVariant(fd, path);

  const { error } = await supabase
    .from("product_variants")
    .update({ ...variant, active: fd.get("variant_active") === "on" })
    .eq("id", variantId)
    .eq("product_id", productId);
  if (error) fail(path, isPriceRequired(error) ? PRICE_REQUIRED_MSG : skuOrMsg(error.code, error.message));
  done(path, `Variação "${variant.name}" salva.`);
}

/* ---------- fotos ---------- */

/**
 * O navegador envia o arquivo direto ao Storage (sem passar pelo servidor, evitando limite de tamanho
 * da Vercel) e depois chama esta ação para registrar as fotos no produto.
 */
export async function registerImages(
  productId: string,
  paths: string[],
  variantId: string | null = null
): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const staff = await getStaff();
  if (!staff || !can(staff, "products", "write")) return { ok: false, error: "Seu cargo não tem permissão para editar produtos." };
  const supabase = await createClient();

  const valid = paths.filter((p) => p.startsWith(`${productId}/`) && !p.includes(".."));
  const { data: existing } = await supabase.from("product_images").select("sort_order").eq("product_id", productId);
  const room = MAX_IMAGES - (existing?.length ?? 0);
  const accepted = valid.slice(0, Math.max(0, room));
  const rejected = valid.slice(accepted.length);
  if (rejected.length) await supabase.storage.from("products").remove(rejected);
  if (!accepted.length) return { ok: false, error: `Limite de ${MAX_IMAGES} fotos por produto.` };

  let order = Math.max(-1, ...(existing ?? []).map((i) => i.sort_order ?? 0));
  const { error } = await supabase
    .from("product_images")
    .insert(accepted.map((storage_path) => ({ product_id: productId, variant_id: variantId || null, storage_path, sort_order: ++order })));
  if (error) {
    await supabase.storage.from("products").remove(accepted);
    return { ok: false, error: `Erro ao registrar fotos: ${error.message}` };
  }

  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/");
  return { ok: true, count: accepted.length };
}

/**
 * Vídeo do produto (um por produto). O navegador envia o arquivo direto ao Storage e chama esta ação
 * com o caminho; `null` remove. O vídeo anterior é apagado do Storage.
 */
export async function setProductVideo(
  productId: string,
  path: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const staff = await getStaff();
  if (!staff || !can(staff, "products", "write")) return { ok: false, error: "Seu cargo não tem permissão para editar produtos." };
  if (path && (!path.startsWith(`${productId}/`) || path.includes(".."))) return { ok: false, error: "Caminho de vídeo inválido." };

  const supabase = await createClient();
  const { data: before } = await supabase.from("products").select("video_path").eq("id", productId).maybeSingle();
  const { error } = await supabase.from("products").update({ video_path: path }).eq("id", productId);
  if (error) {
    if (path) await supabase.storage.from("products").remove([path]);
    return { ok: false, error: error.message };
  }
  if (before?.video_path && before.video_path !== path) await supabase.storage.from("products").remove([before.video_path]);

  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteImage(productId: string, imageId: string) {
  const path = `/admin/produtos/${productId}`;
  await guard(path);
  const supabase = await createClient();

  const { data: img } = await supabase
    .from("product_images")
    .select("storage_path")
    .eq("id", imageId)
    .eq("product_id", productId)
    .maybeSingle();
  if (!img) fail(path, "Foto não encontrada.");

  const { error } = await supabase.from("product_images").delete().eq("id", imageId);
  if (error) fail(path, error.message);
  await supabase.storage.from("products").remove([img.storage_path]);
  done(path, "Foto removida.");
}

/** Liga a foto a uma variação (ex.: só aparece quando o cliente escolhe "Vermelho"). Vazio = todas. */
export async function setImageVariant(productId: string, imageId: string, fd: FormData) {
  const path = `/admin/produtos/${productId}`;
  await guard(path);
  const variantId = text(fd, "variant_id") || null;
  const supabase = await createClient();
  if (variantId) {
    const { data: v } = await supabase.from("product_variants").select("id").eq("id", variantId).eq("product_id", productId).maybeSingle();
    if (!v) fail(path, "Variação inválida para este produto.");
  }
  const { error } = await supabase.from("product_images").update({ variant_id: variantId }).eq("id", imageId).eq("product_id", productId);
  if (error) fail(path, error.message);
  done(path, "Foto atualizada.");
}

export async function makeCover(productId: string, imageId: string) {
  const path = `/admin/produtos/${productId}`;
  await guard(path);
  const supabase = await createClient();

  const { data: imgs } = await supabase.from("product_images").select("sort_order").eq("product_id", productId);
  const min = Math.min(0, ...(imgs ?? []).map((i) => i.sort_order ?? 0));
  const { error } = await supabase.from("product_images").update({ sort_order: min - 1 }).eq("id", imageId);
  if (error) fail(path, error.message);
  done(path, "Capa atualizada.");
}
