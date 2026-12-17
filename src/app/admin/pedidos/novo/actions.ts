"use server";

import { revalidatePath } from "next/cache";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { digits, isValidCpf, isValidPhone } from "@/lib/validators";
import { getStoreScope, workingStore } from "@/lib/admin-store";
import { sellersOf } from "@/lib/sellers";
import { payLabel, readPayment } from "@/lib/sale-payment";

export type ManualOrderInput = {
  customer: { name: string; whatsapp: string; cpf: string; email: string };
  items: { variantId: string; quantity: number; unitPriceCents: number }[];
  delivery: "pickup" | "delivery";
  address: { cep: string; street: string; number: string; complement: string; district: string; city: string; state: string };
  feeCents: number;
  paymentNote: string;
  /** Vendedor da venda (0066): já vem quem está lançando; dá para lançar a venda de um colega. */
  sellerId: string;
  /** Loja da venda (07/12/2026): em "Todas as lojas" a tela pergunta antes; o estoque sai dela. */
  storeId: string;
  /** Forma de pagamento (0070): sai no recibo. */
  paidWith: string;
  installments: number;
  note: string;
};

export async function createManualOrder(input: ManualOrderInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const staff = await getStaff();
  if (!staff || !can(staff, "orders", "write")) return { ok: false, error: "Seu cargo não pode registrar pedidos." };
  // multiloja: a venda sai do estoque da loja escolhida na tela (em "Todas as lojas", a tela pergunta antes)
  const scope = await getStoreScope(staff.user_id);
  const store = scope.stores.find((s) => s.id === input.storeId) ?? (scope.multi ? null : workingStore(scope));
  if (!store) return { ok: false, error: scope.stores.length ? "Escolha em qual loja foi a venda." : "Seu acesso não inclui nenhuma loja." };

  const name = input.customer.name.trim();
  if (!name) return { ok: false, error: "Informe o nome do cliente." };
  if (input.customer.whatsapp && !isValidPhone(input.customer.whatsapp)) return { ok: false, error: "WhatsApp inválido." };
  if (input.customer.cpf && !isValidCpf(input.customer.cpf)) return { ok: false, error: "CPF inválido (ou deixe em branco)." };

  const items = input.items.filter((i) => i.variantId);
  if (!items.length) return { ok: false, error: "Adicione pelo menos um produto." };
  if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1 || !Number.isInteger(i.unitPriceCents) || i.unitPriceCents < 0))
    return { ok: false, error: "Confira quantidades e preços dos itens." };
  // preço a definir (0078): item sem valor não entra na venda; o vendedor digita o preço combinado
  if (items.some((i) => i.unitPriceCents === 0)) return { ok: false, error: "Informe o preço de cada item (não pode ficar zerado)." };
  if (!Number.isInteger(input.feeCents) || input.feeCents < 0) return { ok: false, error: "Frete inválido." };
  const pay = readPayment(input.paidWith, input.installments);
  if ("error" in pay) return { ok: false, error: pay.error };

  const address =
    input.delivery === "delivery"
      ? {
          cep: digits(input.address.cep),
          street: input.address.street.trim(),
          number: input.address.number.trim(),
          complement: input.address.complement.trim() || null,
          district: input.address.district.trim() || null,
          city: input.address.city.trim(),
          state: input.address.state.trim().toUpperCase(),
        }
      : null;
  if (address && (!address.street || !address.number || !address.city))
    return { ok: false, error: "Para entrega, informe rua, número e cidade." };

  const db = createServiceClient();
  // vendedor da venda (0066): alguém da equipe que atende esta loja
  const sellerId = input.sellerId || staff.user_id;
  if (!(await sellersOf(store.id)).some((s) => s.user_id === sellerId))
    return { ok: false, error: `Escolha um vendedor da equipe de ${store.name}.` };
  const { data, error } = await db.rpc("create_manual_order", {
    p_actor: staff.user_id,
    p_customer: {
      name,
      whatsapp: digits(input.customer.whatsapp) || null,
      cpf: digits(input.customer.cpf) || null,
      email: input.customer.email.trim() || null,
    },
    p_items: items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity, unit_price_cents: i.unitPriceCents })),
    p_delivery: input.delivery,
    p_address: address,
    p_fee_cents: input.feeCents,
    p_payment_note: [payLabel(pay.paidWith, pay.installments), input.paymentNote.trim()].filter(Boolean).join(" · "),
    p_note: input.note,
    p_store: store.id,
  });
  if (error || !data) {
    if (error?.message.startsWith("insufficient_stock"))
      return { ok: false, error: `Algum item não tem estoque disponível suficiente em ${store.name}.` };
    if (error?.message.includes("invalid_store")) return { ok: false, error: `${store.name} está inativa e não pode registrar vendas.` };
    return { ok: false, error: `Não foi possível registrar: ${error?.message}` };
  }

  const order = data as unknown as { id: string; number: number; total_cents: number };
  // o vendedor é gravado pelo servidor (o banco recusa a troca pela API, 0066)
  await db.from("orders").update({ seller_id: sellerId, paid_with: pay.paidWith, paid_installments: pay.installments }).eq("id", order.id);
  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "order.manual_create",
    entity: "orders",
    entity_id: order.id,
    data: { number: order.number, total_cents: order.total_cents, payment: input.paymentNote, store: store.name, seller: sellerId },
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout");
  return { ok: true, id: order.id };
}
