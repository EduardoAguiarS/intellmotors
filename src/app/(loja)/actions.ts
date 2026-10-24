"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { currentCartId, ensureCart } from "@/lib/cart";
import { lookupCep, onlyDigits } from "@/lib/cep";
import { createClient, createServiceClient } from "@/lib/supabase/server";

type VariantCheck = { id: string; active: boolean | null; stock: number; reserved: number; product: { active: boolean | null } | null };

async function variantAvailability(variantId: string) {
  const { data } = await createServiceClient()
    .from("product_variants")
    .select("id, active, stock, reserved, product:products(active)")
    .eq("id", variantId)
    .maybeSingle();
  const v = data as unknown as VariantCheck | null;
  if (!v || v.active === false || v.product?.active === false) return null;
  return Math.max(0, v.stock - v.reserved);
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
  const user = await getUser();
  const { error } = await createServiceClient()
    .from("stock_alerts")
    .insert({ variant_id: variantId, email: clean, user_id: user?.id ?? null });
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
  | { ok: true; served: false; city: string | null; state: string | null };

export async function checkCep(cep: string): Promise<CepResult> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return { ok: false, error: "Digite os 8 números do CEP." };

  const supabase = await createClient();
  const [{ data: area }, info] = await Promise.all([
    supabase.rpc("find_service_area", { p_cep: d }),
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
  return { ok: true, served: false, city: info.city, state: info.state };
}
