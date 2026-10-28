"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getUser } from "@/lib/auth";
import { currentCartId, ensureCart } from "@/lib/cart";
import { lookupCep, onlyDigits } from "@/lib/cep";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { SITE_STORE_COOKIE, getOnlineStores, getSiteStore } from "@/lib/site-store";

type VariantCheck = { id: string; active: boolean | null; stock: number; reserved: number; product: { active: boolean | null } | null };

/** Disponível NA LOJA que o site está mostrando (multiloja). null = produto ou opção fora de venda. */
async function variantAvailability(variantId: string) {
  const db = createServiceClient();
  const [{ data }, store] = await Promise.all([
    db.from("product_variants").select("id, active, stock, reserved, product:products(active)").eq("id", variantId).maybeSingle(),
    getSiteStore(),
  ]);
  const v = data as unknown as VariantCheck | null;
  if (!v || v.active === false || v.product?.active === false) return null;
  // loja principal: o número da variação já é o dela (0038); outra loja: o saldo dela
  if (!store || store.is_default) return Math.max(0, v.stock - v.reserved);
  const { data: s } = await db.from("store_stock").select("stock, reserved").eq("store_id", store.id).eq("variant_id", variantId).maybeSingle();
  return s ? Math.max(0, s.stock - s.reserved) : 0;
}

/** O carrinho é da loja que o site está mostrando: o checkout e o pedido saem dela (0043). */
async function syncCartStore(cartId: string) {
  const store = await getSiteStore();
  if (!store) return;
  const db = createServiceClient();
  const { data: cart } = await db.from("carts").select("store_id").eq("id", cartId).maybeSingle();
  if (cart && cart.store_id !== store.id) await db.from("carts").update({ store_id: store.id }).eq("id", cartId);
}

/* ---------- loja do cliente (multiloja) ---------- */

/**
 * Cliente escolhe a loja ("Sua loja"). Grava no aparelho e, logado, na conta; o carrinho passa a ser dessa loja.
 * Volta para a mesma página. Loja que não vende pelo site é ignorada.
 */
export async function chooseSiteStore(fd: FormData) {
  const id = String(fd.get("store") ?? "");
  const next = String(fd.get("next") ?? "/");
  const back = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/admin") ? next : "/";
  const store = (await getOnlineStores()).find((s) => s.id === id);
  if (store) {
    (await cookies()).set(SITE_STORE_COOKIE, store.id, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    const user = await getUser();
    if (user) {
      // própria conta (RLS): a loja preferida vale também no outro aparelho
      await ((await createClient()) as unknown as SupabaseClient).from("profiles").update({ preferred_store_id: store.id }).eq("id", user.id);
    }
    const cartId = await currentCartId();
    if (cartId) await createServiceClient().from("carts").update({ store_id: store.id }).eq("id", cartId);
    revalidatePath("/", "layout");
  }
  redirect(back);
}

export type StoreForCep = { id: string; name: string; city: string; feeCents: number; freeAboveCents: number | null };

/** Lojas que vendem pelo site e entregam neste CEP (para "Quem entrega no meu CEP?"). */
export async function storesForCep(cep: string): Promise<{ ok: true; stores: StoreForCep[]; city: string | null } | { ok: false; error: string }> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return { ok: false, error: "Digite os 8 números do CEP." };
  const [stores, info] = await Promise.all([getOnlineStores(), lookupCep(d)]);
  const supabase = await createClient();
  const found = await Promise.all(
    stores.map(async (s) => {
      const { data } = await supabase.rpc("find_service_area", { p_cep: d, p_store: s.id });
      const a = data as { id: string | null; delivery_fee_cents: number | null; free_above_cents: number | null } | null;
      return a?.id ? { id: s.id, name: s.name, city: s.city, feeCents: a.delivery_fee_cents ?? 0, freeAboveCents: a.free_above_cents ?? null } : null;
    })
  );
  return { ok: true, stores: found.filter((x): x is StoreForCep => !!x), city: info?.city ?? null };
}

/* ---------- carrinho ---------- */

export async function addToCart(
  variantId: string,
  qty: number
): Promise<{ ok: true; capped: number | null } | { ok: false; error: string }> {
  const q = Math.max(1, Math.min(99, Math.floor(qty) || 1));
  const available = await variantAvailability(variantId);
  if (available === null) return { ok: false, error: "Este produto não está mais disponível." };
  if (available === 0) return { ok: false, error: "Esgotado nesta opção." };

  const db = createServiceClient();
  const cartId = await ensureCart();
  await syncCartStore(cartId);
  const { data: cur } = await db.from("cart_items").select("quantity").eq("cart_id", cartId).eq("variant_id", variantId).maybeSingle();
  const want = (cur?.quantity ?? 0) + q;
  const quantity = Math.min(want, available);

  const { error } = await db
    .from("cart_items")
    .upsert({ cart_id: cartId, variant_id: variantId, quantity }, { onConflict: "cart_id,variant_id" });
  if (error) return { ok: false, error: "Não foi possível adicionar ao carrinho. Tente de novo." };
  await db.from("carts").update({ updated_at: new Date().toISOString() }).eq("id", cartId);

  revalidatePath("/", "layout");
  return { ok: true, capped: quantity < want ? available : null };
}

export async function setCartQty(variantId: string, qty: number) {
  const cartId = await currentCartId();
  if (!cartId) return;
  const db = createServiceClient();

  if (qty <= 0) {
    await db.from("cart_items").delete().eq("cart_id", cartId).eq("variant_id", variantId);
  } else {
    const available = (await variantAvailability(variantId)) ?? 0;
    const quantity = Math.min(Math.floor(qty), 99, Math.max(available, 1));
    await db.from("cart_items").update({ quantity }).eq("cart_id", cartId).eq("variant_id", variantId);
  }
  revalidatePath("/", "layout");
}

export async function removeCartItem(variantId: string) {
  await setCartQty(variantId, 0);
}

/* ---------- avise-me ---------- */

export async function subscribeStockAlert(
  variantId: string,
  email: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return { ok: false, error: "Digite um e-mail válido." };
  // multiloja (0044): o aviso é da loja que o site está mostrando; chega quando o produto entrar NELA
  const [user, store] = await Promise.all([getUser(), getSiteStore()]);
  const { error } = await createServiceClient()
    .from("stock_alerts")
    .insert({ variant_id: variantId, email: clean, user_id: user?.id ?? null, ...(store ? { store_id: store.id } : {}) });
  if (error && error.code !== "23505") return { ok: false, error: "Não foi possível cadastrar. Tente de novo." };
  return { ok: true }; // 23505 = já estava cadastrado: para o cliente é sucesso igual
}

/* ---------- CEP ---------- */

export type CepResult =
  | { ok: false; error: string }
  | {
      ok: true;
      served: true;
      /** nome da área cadastrada no painel (reserva, se o ViaCEP não responder) */
      areaName: string;
      feeCents: number;
      freeAboveCents: number | null;
      /** endereço real do CEP (ViaCEP); vazio em cidades de CEP único */
      street: string | null;
      district: string | null;
      city: string | null;
      state: string | null;
    }
  | {
      ok: true;
      served: false;
      city: string | null;
      state: string | null;
      /** multiloja: outra loja do site que entrega nesse CEP (o cliente pode trocar para ela) */
      otherStore: StoreForCep | null;
    };

/** "Calcular entrega": procura nas áreas DA LOJA que o site está mostrando; senão, diz se outra loja entrega. */
export async function checkCep(cep: string): Promise<CepResult> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return { ok: false, error: "Digite os 8 números do CEP." };

  const supabase = await createClient();
  const store = await getSiteStore();
  const [{ data: area }, info] = await Promise.all([
    supabase.rpc("find_service_area", { p_cep: d, p_store: store?.id }),
    lookupCep(d),
  ]);
  const a = area as { id: string | null; name: string | null; delivery_fee_cents: number | null; free_above_cents: number | null } | null;

  if (a?.id)
    return {
      ok: true,
      served: true,
      areaName: a.name ?? "",
      feeCents: a.delivery_fee_cents ?? 0,
      freeAboveCents: a.free_above_cents ?? null,
      street: info?.street || null,
      district: info?.district || null,
      city: info?.city || null,
      state: info?.state || null,
    };
  if (!info) return { ok: false, error: "CEP não encontrado. Confira os números." };
  const others = await storesForCep(d);
  const otherStore = others.ok ? others.stores.find((s) => s.id !== store?.id) ?? null : null;
  return { ok: true, served: false, city: info.city, state: info.state, otherStore };
}
