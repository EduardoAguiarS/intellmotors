"use server";

import { revalidatePath } from "next/cache";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { digits, isValidCpf, isValidPhone } from "@/lib/validators";
import { principalIfAllowed } from "@/lib/admin-store";

export type ManualOrderInput = {
  customer: { name: string; whatsapp: string; cpf: string; email: string };
  items: { variantId: string; quantity: number; unitPriceCents: number }[];
  delivery: "pickup" | "delivery";
  address: { cep: string; street: string; number: string; complement: string; district: string; city: string; state: string };
  feeCents: number;
  paymentNote: string;
  note: string;
};

export async function createManualOrder(input: ManualOrderInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const staff = await getStaff();
  if (!staff || !can(staff, "orders", "write")) return { ok: false, error: "Seu cargo não pode registrar pedidos." };
  // multiloja: até a 3d-2 a venda manual sai do estoque da loja principal
  if (!(await principalIfAllowed(staff.user_id)))
    return { ok: false, error: "Por enquanto a venda manual sai do estoque da loja principal, e seu acesso não inclui ela." };

  const name = input.customer.name.trim();
  if (!name) return { ok: false, error: "Informe o nome do cliente." };
  if (input.customer.whatsapp && !isValidPhone(input.customer.whatsapp)) return { ok: false, error: "WhatsApp inválido." };
  if (input.customer.cpf && !isValidCpf(input.customer.cpf)) return { ok: false, error: "CPF inválido (ou deixe em branco)." };

  const items = input.items.filter((i) => i.variantId);
  if (!items.length) return { ok: false, error: "Adicione pelo menos um produto." };
  if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1 || !Number.isInteger(i.unitPriceCents) || i.unitPriceCents < 0))
    return { ok: false, error: "Confira quantidades e preços dos itens." };
  if (!Number.isInteger(input.feeCents) || input.feeCents < 0) return { ok: false, error: "Frete inválido." };
  if (!input.paymentNote.trim()) return { ok: false, error: "Informe como o cliente pagou (ex.: Pix na conta, maquininha 10x)." };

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
    p_payment_note: input.paymentNote,
    p_note: input.note,
  });
  if (error || !data) {
    if (error?.message.startsWith("insufficient_stock")) return { ok: false, error: "Algum item não tem estoque disponível suficiente." };
    return { ok: false, error: `Não foi possível registrar: ${error?.message}` };
  }

  const order = data as unknown as { id: string; number: number; total_cents: number };
  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "order.manual_create",
    entity: "orders",
    entity_id: order.id,
    data: { number: order.number, total_cents: order.total_cents, payment: input.paymentNote },
  });
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout");
  return { ok: true, id: order.id };
}
