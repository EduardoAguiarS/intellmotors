"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { getCart } from "@/lib/cart";
import { formatCep, lookupCep, type CepInfo } from "@/lib/cep";
import { brl } from "@/lib/format";
import { checkoutError, type DeliveryMethod, type ErrorField, type PaymentMethod } from "@/lib/orders";
import { waLink } from "@/lib/store";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { digits, isValidCpf, isValidPhone, parseBirth } from "@/lib/validators";
import { getSiteStore, storeContact } from "@/lib/site-store";
import type { Database } from "@/lib/supabase/database.types";

type ProfileUpdate = Database["public"]["Tables"]["profiles"]["Update"];

export type Quote = {
  items: { variant_id: string; product_name: string; variant_name: string; unit_price_cents: number; quantity: number; available: number }[];
  errors: string[];
  subtotal: number;
  discount: number;
  coupon_code: string | null;
  coupon_dropped: boolean;
  pix_discount: number;
  pix_potential: number;
  fee: number;
  /** por que o frete ficou nesse valor */
  fee_reason: null | "release" | "free_product" | "free_threshold";
  area_fee: number | null;
  shipping_extra: number;
  free_above: number | null;
  free_missing: number | null;
  total: number;
  cep_status: null | "served" | "not_served" | "invalid" | "released";
  area_name: string | null;
  max_installments: number | null;
  interest_free: number | null;
  min_installment_cents: number;
  reserve_minutes: number;
  /** multiloja (0043): loja do carrinho e, se ela não entrega no CEP, outra loja do site que entrega */
  store_id?: string | null;
  store_name?: string | null;
  store_pickup?: boolean;
  other_store_id?: string | null;
  other_store_name?: string | null;
  other_store_fee?: number | null;
};

export type QuoteInput = {
  delivery: DeliveryMethod;
  payment: PaymentMethod;
  cep: string | null;
  coupon: string | null;
  token: string | null;
};

/** Prévia dos valores, calculada no banco com a mesma função que cria o pedido. */
export async function quoteCheckout(input: QuoteInput): Promise<Quote | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("checkout_quote", {
    p_delivery: input.delivery,
    p_payment: input.payment,
    p_cep: input.cep ? digits(input.cep) : undefined,
    p_coupon_code: input.coupon ?? undefined,
    p_release_token: input.token ?? undefined,
  });
  if (error || !data) return null;
  return data as unknown as Quote;
}

export async function lookupCepAction(cep: string): Promise<CepInfo | null> {
  return lookupCep(cep);
}

/* ---------- CEP fora da área: pedido de liberação ---------- */

export async function requestRelease(cepRaw: string): Promise<{ ok: true; waUrl: string } | { ok: false; error: string }> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Entre na sua conta para continuar." };
  const cep = digits(cepRaw);
  if (cep.length !== 8) return { ok: false, error: "Digite os 8 números do CEP." };

  const [cart, info, store] = await Promise.all([getCart(), lookupCep(cep), getSiteStore()]);
  if (!cart.lines.length) return { ok: false, error: "Seu carrinho está vazio." };
  // multiloja: o pedido de liberação vai para a equipe da loja do carrinho, pelo WhatsApp dela
  const contact = storeContact(store);

  const items = cart.lines.map((l) => ({
    variant_id: l.variantId,
    quantity: l.quantity,
    name: `${l.productName}${l.variantName !== "Padrão" ? ` (${l.variantName})` : ""}`,
    unit_price_cents: l.unitPrice,
  }));

  // reaproveita uma solicitação pendente do mesmo CEP em vez de criar várias
  const db = createServiceClient();
  const storeId = store?.id ?? undefined;
  let existingQuery = db
    .from("sale_release_requests")
    .select("id")
    .eq("user_id", user.id)
    .eq("cep", cep)
    .eq("status", "pending");
  if (storeId) existingQuery = existingQuery.eq("store_id", storeId);
  const { data: existing } = await existingQuery.limit(1).maybeSingle();

  const { error } = existing
    ? await db.from("sale_release_requests").update({ items, city: info?.city ?? null, state: info?.state ?? null }).eq("id", existing.id)
    : await db
        .from("sale_release_requests")
        .insert({ user_id: user.id, cep, city: info?.city ?? null, state: info?.state ?? null, items, ...(storeId ? { store_id: storeId } : {}) });
  if (error) return { ok: false, error: "Não foi possível registrar o pedido. Tente de novo." };

  const where = info ? `${info.city}/${info.state}` : "minha cidade";
  const text =
    `Olá! Quero comprar pelo site, mas o meu CEP ${formatCep(cep)} (${where}) ainda não está na área de entrega.\n\n` +
    items.map((i) => `• ${i.quantity}x ${i.name} — ${brl(i.unit_price_cents * i.quantity)}`).join("\n") +
    `\n\nSubtotal: ${brl(cart.subtotal)}\nVocês conseguem entregar?`;
  return { ok: true, waUrl: waLink(text, contact.whatsapp) };
}

/* ---------- finalizar ---------- */

export type PlaceInput = QuoteInput & {
  full_name: string;
  whatsapp: string;
  phone_is_whatsapp: boolean;
  cpf: string;
  birth: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
};

export async function placeOrder(
  input: PlaceInput
): Promise<{ ok: true; orderId: string } | { ok: false; field: ErrorField; error: string }> {
  const user = await getUser();
  if (!user) return { ok: false, field: null, error: "Sua sessão expirou. Entre de novo para finalizar." };

  // dados pessoais
  const name = input.full_name.trim().replace(/\s+/g, " ");
  if (name.split(" ").length < 2) return { ok: false, field: "profile", error: "Digite seu nome completo (nome e sobrenome)." };
  if (!isValidPhone(input.whatsapp)) return { ok: false, field: "profile", error: "Telefone inválido. Use DDD + número, ex.: (18) 99999-0000." };
  if (!isValidCpf(input.cpf)) return { ok: false, field: "profile", error: "CPF inválido. Confira os números." };
  const birth = parseBirth(input.birth);
  if (!birth) return { ok: false, field: "profile", error: "Data de nascimento inválida. Use dd/mm/aaaa." };

  const profile: ProfileUpdate = {
    full_name: name,
    whatsapp: digits(input.whatsapp),
    phone_is_whatsapp: input.phone_is_whatsapp,
    cpf: digits(input.cpf),
    birth_date: birth,
  };

  // endereço (só obrigatório para entrega)
  if (input.delivery === "delivery") {
    const cep = digits(input.cep);
    const state = input.state.trim().toUpperCase();
    if (cep.length !== 8) return { ok: false, field: "address", error: "Digite os 8 números do CEP." };
    if (!input.street.trim() || !input.number.trim() || !input.city.trim() || !/^[A-Z]{2}$/.test(state))
      return { ok: false, field: "address", error: "Complete o endereço: rua, número, cidade e UF." };
    Object.assign(profile, {
      cep,
      street: input.street.trim(),
      number: input.number.trim(),
      complement: input.complement.trim() || null,
      district: input.district.trim() || null,
      city: input.city.trim(),
      state,
    });
  }

  const supabase = await createClient();
  const { error: pErr } = await supabase.from("profiles").update(profile).eq("id", user.id);
  if (pErr)
    return pErr.code === "23505"
      ? { ok: false, field: "profile", error: "Este CPF já está cadastrado em outra conta. Entre com ela ou fale com a loja." }
      : { ok: false, field: "profile", error: "Não foi possível salvar seus dados. Tente de novo." };

  const { data: order, error } = await supabase.rpc("create_order", {
    p_delivery: input.delivery,
    p_payment: input.payment,
    p_coupon_code: input.coupon ?? undefined,
    p_release_token: input.token ?? undefined,
  });
  if (error || !order) {
    const e = checkoutError(error?.message ?? "");
    return { ok: false, field: e.field, error: e.text };
  }

  revalidatePath("/", "layout");
  return { ok: true, orderId: (order as unknown as { id: string }).id };
}
