import { notFound, redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { STORE_COLUMNS } from "@/lib/stores";
import { fmtDateTime } from "@/lib/format";
import { maskCpf, maskPhone } from "@/lib/validators";
import { PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { payLabel } from "@/lib/sale-payment";
import { ReceiptPaper } from "@/components/receipt-paper";
import { PrintBar } from "../../print-bar";
import { PRINT_CSS, storeHeader, type ReceiptStore } from "../../receipt-utils";

export const metadata = { title: "Recibo" };

type O = {
  id: string;
  number: number;
  store_id: string;
  status: string;
  customer: { name?: string; cpf?: string; whatsapp?: string } | null;
  address: { street?: string; number?: string; district?: string | null; city?: string; state?: string } | null;
  subtotal_cents: number;
  discount_cents: number;
  pix_discount_cents: number | null;
  delivery_fee_cents: number;
  total_cents: number;
  payment_method: PaymentMethod | null;
  paid_with: string | null;
  paid_installments: number | null;
  paid_at: string | null;
  created_at: string;
  seller_id: string | null;
  items: { product_name: string; variant_name: string; quantity: number; unit_price_cents: number }[];
};

/** Recibo da venda (07/12/2026, modelo da loja). Só para a equipe que vê o pedido. */
export default async function ReciboPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/entrar");
  if (!can(staff, "orders", "read")) redirect("/admin");
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select(
      "id, number, store_id, status, customer, address, subtotal_cents, discount_cents, pix_discount_cents, delivery_fee_cents, total_cents, payment_method, paid_with, paid_installments, paid_at, created_at, seller_id, items:order_items(product_name, variant_name, quantity, unit_price_cents)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const o = data as unknown as O;
  const scope = await getStoreScope(staff.user_id);
  if (!canSeeStore(scope, o.store_id)) notFound();
  const db = createServiceClient();
  const [{ data: store }, { data: seller }] = await Promise.all([
    db.from("stores").select(`${STORE_COLUMNS}, legal_name, state_reg`).eq("id", o.store_id).maybeSingle(),
    o.seller_id ? db.from("staff_users").select("display_name").eq("user_id", o.seller_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const a = o.address ?? {};
  const address = [[a.street, a.number].filter(Boolean).join(", "), a.district, a.city].filter(Boolean).join(", ") || null;

  return (
    <main className="min-h-screen bg-neutral-100 py-6 print:bg-white print:py-0">
      <style>{PRINT_CSS}</style>
      <PrintBar back={`/admin/pedidos/${o.id}`} />
      <ReceiptPaper
        d={{
          store: storeHeader(store as unknown as ReceiptStore | null),
          items: o.items.map((i, k) => ({
            code: String(k + 1),
            desc: `${i.product_name}${i.variant_name && i.variant_name !== "Padrão" ? ` ${i.variant_name}` : ""}`,
            qty: i.quantity,
            unitCents: i.unit_price_cents,
            totalCents: i.unit_price_cents * i.quantity,
          })),
          feeCents: o.delivery_fee_cents,
          grossCents: o.subtotal_cents + o.delivery_fee_cents,
          discountCents: o.discount_cents + (o.pix_discount_cents ?? 0),
          totalCents: o.total_cents,
          payment: payLabel(o.paid_with, o.paid_installments) ?? (o.payment_method ? PAYMENT_LABEL[o.payment_method] : null),
          ref: `Pedido: #${o.number} · venda em ${fmtDateTime(o.paid_at ?? o.created_at)}`,
          seller: (seller as { display_name: string | null } | null)?.display_name ?? null,
          customer: {
            name: o.customer?.name ?? null,
            address,
            doc: o.customer?.cpf ? maskCpf(o.customer.cpf) : null,
            phone: o.customer?.whatsapp ? maskPhone(o.customer.whatsapp) : null,
          },
          issuedAt: fmtDateTime(new Date().toISOString()),
        }}
      />
    </main>
  );
}
