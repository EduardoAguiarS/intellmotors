import { cache } from "react";
import { cookies } from "next/headers";
import { getUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { effectivePrice, publicImageUrl, sortImages } from "@/lib/products";
import { getSettings } from "@/lib/settings";
import {
  PRODUCT_PAYMENT_COLUMNS, cartPayment, rulesFor, type PaymentRules, type ProductPaymentOverrides,
} from "@/lib/payment";
import { getSiteStockMap, getSiteStore } from "@/lib/site-store";

/**
 * Carrinho persistente.
 * - Logado: carts.user_id
 * - Anônimo: carts.session_id, guardado no cookie httpOnly `im_cart`
 * Todo acesso usa a service role, sempre filtrando pelo user_id (vindo do JWT validado)
 * ou pelo session_id do cookie. O navegador nunca escolhe qual carrinho lê.
 */
export const CART_COOKIE = "im_cart";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 60; // 60 dias

type Db = ReturnType<typeof createServiceClient>;

async function findCart(db: Db, userId: string | null, sessionId: string | null) {
  if (userId) {
    const { data } = await db.from("carts").select("id").eq("user_id", userId).maybeSingle();
    return data?.id ?? null;
  }
  if (sessionId) {
    const { data } = await db.from("carts").select("id").eq("session_id", sessionId).is("user_id", null).maybeSingle();
    return data?.id ?? null;
  }
  return null;
}

/** id do carrinho atual, sem criar. */
export async function currentCartId() {
  const user = await getUser();
  const sessionId = user ? null : (await cookies()).get(CART_COOKIE)?.value ?? null;
  return findCart(createServiceClient(), user?.id ?? null, sessionId);
}

/** id do carrinho atual, criando se preciso. Só chamar de Server Actions / Route Handlers (pode gravar cookie). */
export async function ensureCart(): Promise<string> {
  const db = createServiceClient();
  const user = await getUser();
  const jar = await cookies();
  let sessionId = user ? null : jar.get(CART_COOKIE)?.value ?? null;

  const existing = await findCart(db, user?.id ?? null, sessionId);
  if (existing) return existing;

  if (!user && !sessionId) {
    sessionId = crypto.randomUUID();
    jar.set(CART_COOKIE, sessionId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: COOKIE_MAX_AGE,
      path: "/",
    });
  }

  const { data, error } = await db
    .from("carts")
    .insert(user ? { user_id: user.id } : { session_id: sessionId })
    .select("id")
    .single();
  if (data) return data.id;

  // corrida: outra aba criou ao mesmo tempo
  const again = await findCart(db, user?.id ?? null, sessionId);
  if (again) return again;
  throw new Error(`Não foi possível criar o carrinho: ${error?.message}`);
}

export type CartLine = {
  variantId: string;
  productName: string;
  productSlug: string;
  variantName: string;
  unitPrice: number;
  oldPrice: number | null;
  quantity: number;
  available: number;
  image: string | null;
  rules: PaymentRules;
  /** unavailable: inativo ou esgotado · insufficient: pediu mais do que tem */
  problem: null | "unavailable" | "insufficient";
};

type ItemRow = {
  quantity: number;
  variant: {
    id: string;
    name: string;
    price_cents: number;
    promo_price_cents: number | null;
    stock: number;
    reserved: number;
    active: boolean | null;
    product: (ProductPaymentOverrides & {
      name: string;
      slug: string;
      active: boolean | null;
      images: { storage_path: string; sort_order: number | null; variant_id: string | null }[];
    }) | null;
  } | null;
};

/**
 * Carrinho completo com preço e disponibilidade atuais. Cacheado por request (header + página usam o mesmo).
 * Multiloja: a disponibilidade é a da loja que o site está mostrando, e o carrinho fica marcado com ela (o
 * checkout e o pedido saem dessa loja). Trocar de loja com itens no carrinho: os itens ficam e o que faltar na
 * loja nova aparece marcado ("esgotado" / "só tem X").
 */
export const getCart = cache(async () => {
  const [cartId, settings, store, stockMap] = await Promise.all([currentCartId(), getSettings(), getSiteStore(), getSiteStockMap()]);
  const storeRules = rulesFor(settings);
  if (!cartId) return { cartId: null, lines: [] as CartLine[], count: 0, subtotal: 0, pixDiscount: 0, rules: storeRules };

  const db = createServiceClient();
  // carrinho sempre da loja do site (ex.: a loja escolhida deixou de vender pelo site e o site voltou para a principal);
  // só grava quando muda (leitura é barata; gravação também registra a autoria)
  if (store) {
    const { data: cart } = await db.from("carts").select("store_id").eq("id", cartId).maybeSingle();
    if (cart && cart.store_id !== store.id) await db.from("carts").update({ store_id: store.id }).eq("id", cartId);
  }

  const { data } = await db
    .from("cart_items")
    .select(
      `quantity, variant:product_variants(id, name, price_cents, promo_price_cents, stock, reserved, active, product:products(name, slug, active, ${PRODUCT_PAYMENT_COLUMNS}, images:product_images(storage_path, sort_order, variant_id)))`
    )
    .eq("cart_id", cartId);

  const lines: CartLine[] = ((data ?? []) as unknown as ItemRow[])
    .filter((r) => r.variant?.product)
    .map((r): CartLine => {
      const v = r.variant!;
      const p = v.product!;
      // saldo da loja do site (na principal, o número da variação já é o dela)
      const s = stockMap ? stockMap.get(v.id) ?? { stock: 0, reserved: 0 } : v;
      const available = Math.max(0, s.stock - s.reserved);
      // foto da própria variação → foto geral → qualquer uma
      const cover =
        sortImages(p.images.filter((i) => i.variant_id === v.id))[0] ??
        sortImages(p.images.filter((i) => !i.variant_id))[0] ??
        sortImages(p.images)[0];
      const problem: CartLine["problem"] =
        v.active === false || p.active === false || available === 0 ? "unavailable" : r.quantity > available ? "insufficient" : null;
      return {
        variantId: v.id,
        productName: p.name,
        productSlug: p.slug,
        variantName: v.name,
        unitPrice: effectivePrice(v),
        oldPrice: v.promo_price_cents ? v.price_cents : null,
        quantity: r.quantity,
        available,
        image: cover ? publicImageUrl(cover.storage_path) : null,
        rules: rulesFor(settings, p),
        problem,
      };
    })
    .sort((a, b) => a.productName.localeCompare(b.productName, "pt-BR"));

  const valid = lines.filter((l) => l.problem !== "unavailable");
  const pay = cartPayment(
    valid.map((l) => ({ total: l.unitPrice * Math.min(l.quantity, l.available), rules: l.rules })),
    storeRules
  );
  return {
    cartId,
    lines,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal: pay.subtotal,
    pixDiscount: pay.pixDiscount,
    rules: pay.rules,
  };
});

/**
 * Link de liberação aberto com o carrinho vazio (outro aparelho, carrinho limpo…):
 * restaura os itens que estavam na solicitação. Só para o dono da solicitação e link válido.
 * Retorna true se restaurou (a página deve recarregar).
 */
export async function restoreCartFromRelease(userId: string, token: string) {
  const db = createServiceClient();
  const { data } = await db
    .from("sale_release_tokens")
    .select("used_at, expires_at, request:sale_release_requests!inner(user_id, status, items)")
    .eq("token", token)
    .maybeSingle();
  const t = data as unknown as {
    used_at: string | null;
    expires_at: string;
    request: { user_id: string; status: string; items: { variant_id: string; quantity: number }[] };
  } | null;
  if (!t || t.used_at || new Date(t.expires_at) <= new Date() || t.request.user_id !== userId || t.request.status !== "released") return false;

  let cartId = await findCart(db, userId, null);
  if (cartId) {
    const { count } = await db.from("cart_items").select("*", { count: "exact", head: true }).eq("cart_id", cartId);
    if (count) return false; // já tem itens: respeita o carrinho atual
  } else {
    const { data: c } = await db.from("carts").insert({ user_id: userId }).select("id").single();
    cartId = c?.id ?? null;
  }
  if (!cartId || !t.request.items?.length) return false;

  await db.from("cart_items").upsert(
    t.request.items.map((i) => ({ cart_id: cartId!, variant_id: i.variant_id, quantity: i.quantity })),
    { onConflict: "cart_id,variant_id" }
  );
  return true;
}

/** Devolve itens ao carrinho da conta (fica a maior quantidade se o item já estiver lá). */
export async function restoreCartItems(userId: string, items: { variant_id: string; quantity: number }[]) {
  if (!items.length) return;
  const db = createServiceClient();
  let cartId = await findCart(db, userId, null);
  if (!cartId) {
    const { data } = await db.from("carts").insert({ user_id: userId }).select("id").single();
    cartId = data?.id ?? null;
  }
  if (!cartId) return;
  const { data: existing } = await db.from("cart_items").select("variant_id, quantity").eq("cart_id", cartId);
  const current = new Map((existing ?? []).map((i) => [i.variant_id, i.quantity]));
  await db.from("cart_items").upsert(
    items.map((i) => ({ cart_id: cartId!, variant_id: i.variant_id, quantity: Math.max(i.quantity, current.get(i.variant_id) ?? 0) })),
    { onConflict: "cart_id,variant_id" }
  );
}

/**
 * Ao logar: junta o carrinho anônimo (cookie) no carrinho da conta.
 * Para o mesmo item fica a maior quantidade (não soma, para não dobrar sem querer).
 */
export async function mergeAnonCart(userId: string) {
  const jar = await cookies();
  const sid = jar.get(CART_COOKIE)?.value;
  if (!sid) return;
  const db = createServiceClient();
  const anonId = await findCart(db, null, sid);

  if (anonId) {
    const { data: items } = await db.from("cart_items").select("variant_id, quantity").eq("cart_id", anonId);
    if (items?.length) {
      let userCart = await findCart(db, userId, null);
      if (!userCart) {
        const { data } = await db.from("carts").insert({ user_id: userId }).select("id").single();
        userCart = data?.id ?? null;
      }
      if (userCart) {
        const { data: existing } = await db.from("cart_items").select("variant_id, quantity").eq("cart_id", userCart);
        const current = new Map((existing ?? []).map((i) => [i.variant_id, i.quantity]));
        await db.from("cart_items").upsert(
          items.map((i) => ({
            cart_id: userCart!,
            variant_id: i.variant_id,
            quantity: Math.max(i.quantity, current.get(i.variant_id) ?? 0),
          })),
          { onConflict: "cart_id,variant_id" }
        );
      }
    }
    await db.from("carts").delete().eq("id", anonId);
  }
  jar.delete(CART_COOKIE);
}
