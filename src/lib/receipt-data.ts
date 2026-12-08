/**
 * Dados do recibo (07/12/2026): o mesmo comprovante para a equipe (/recibo/...) e para o cliente
 * (/comprovante/{código}, pelo QR code do papel ou pelo link do WhatsApp). Só servidor (chave de serviço):
 * quem chama confere o acesso. Na versão do cliente o CPF sai mascarado.
 */
import QRCode from "qrcode";
import { createServiceClient } from "@/lib/supabase/server";
import { STORE_COLUMNS, formatWhatsapp } from "@/lib/stores";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { maskCpf, maskPhone } from "@/lib/validators";
import { PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { payLabel } from "@/lib/sale-payment";
import { siteUrl } from "@/lib/store";
import type { ReceiptData } from "@/components/receipt-paper";
import { storeHeader, type ReceiptStore } from "@/app/recibo/receipt-utils";

export type LoadedReceipt = { data: ReceiptData; link: string; qrSvg: string; phone: string | null; customerName: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hideCpf = (cpf: string) => maskCpf(cpf).replace(/^(\d{3})\.\d{3}\.\d{3}/, "$1.***.***");

type O = {
  id: string;
  number: number;
  store_id: string;
  status: string;
  customer: { name?: string; cpf?: string; whatsapp?: string } | null;
  address: { street?: string; number?: string; district?: string | null; city?: string } | null;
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
  receipt_token: string;
  invoice_number: string | null;
  items: { product_name: string; variant_name: string; quantity: number; unit_price_cents: number }[];
};

type Q = {
  id: string;
  code: string | null;
  store_id: string;
  status: string;
  name: string;
  whatsapp: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  closed_cents: number | null;
  closed_at: string | null;
  system_kwp: number | null;
  product_id: string | null;
  paid_with: string | null;
  paid_installments: number | null;
  handled_by: string | null;
  receipt_token: string;
  invoice_number: string | null;
};

async function header(storeId: string, staffId: string | null) {
  const db = createServiceClient();
  const [{ data: store }, { data: seller }] = await Promise.all([
    db.from("stores").select(STORE_COLUMNS).eq("id", storeId).maybeSingle(),
    staffId ? db.from("staff_users").select("display_name").eq("user_id", staffId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return {
    store: storeHeader(store as unknown as ReceiptStore | null),
    seller: (seller as { display_name: string | null } | null)?.display_name ?? null,
  };
}

async function linkAndQr(token: string) {
  const link = new URL(`/comprovante/${token}`, siteUrl()).toString();
  const qrSvg = await QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  return { link, qrSvg };
}

/** Recibo do pedido pago (por id, para a equipe; por código, para o cliente). */
export async function loadOrderReceipt(by: { id?: string; token?: string }, publicView = false): Promise<LoadedReceipt | null> {
  const key = by.token ?? by.id ?? "";
  if (!UUID.test(key)) return null;
  const { data } = await createServiceClient()
    .from("orders")
    .select(
      "id, number, store_id, status, customer, address, subtotal_cents, discount_cents, pix_discount_cents, delivery_fee_cents, total_cents, payment_method, paid_with, paid_installments, paid_at, created_at, seller_id, receipt_token, invoice_number, items:order_items(product_name, variant_name, quantity, unit_price_cents)"
    )
    .eq(by.token ? "receipt_token" : "id", key)
    .maybeSingle();
  if (!data) return null;
  const o = data as unknown as O;
  if (!o.paid_at || o.status === "cancelled" || o.status === "expired") return null;
  const [{ store, seller }, { link, qrSvg }] = await Promise.all([header(o.store_id, o.seller_id), linkAndQr(o.receipt_token)]);
  const a = o.address ?? {};
  const cpf = o.customer?.cpf ? (publicView ? hideCpf(o.customer.cpf) : maskCpf(o.customer.cpf)) : null;
  return {
    link,
    qrSvg,
    phone: o.customer?.whatsapp ?? null,
    customerName: o.customer?.name ?? null,
    data: {
      store,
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
      ref: `Pedido: #${o.number}${o.invoice_number ? ` · NF ${o.invoice_number}` : ""} · venda em ${fmtDateTime(o.paid_at ?? o.created_at)}`,
      seller,
      customer: {
        name: o.customer?.name ?? null,
        address: [[a.street, a.number].filter(Boolean).join(", "), a.district, a.city].filter(Boolean).join(", ") || null,
        doc: cpf,
        phone: o.customer?.whatsapp ? maskPhone(o.customer.whatsapp) : null,
      },
      issuedAt: fmtDateTime(new Date().toISOString()),
    },
  };
}

/** Recibo do orçamento solar Fechado. */
export async function loadSolarReceipt(by: { id?: string; token?: string }): Promise<LoadedReceipt | null> {
  const key = by.token ?? by.id ?? "";
  if (!UUID.test(key)) return null;
  const db = createServiceClient();
  const { data } = await db
    .from("solar_quotes")
    .select("id, code, store_id, status, name, whatsapp, address, city, state, closed_cents, closed_at, system_kwp, product_id, paid_with, paid_installments, handled_by, receipt_token, invoice_number")
    .eq(by.token ? "receipt_token" : "id", key)
    .maybeSingle();
  if (!data) return null;
  const q = data as unknown as Q;
  if (q.status !== "won" || q.closed_cents == null) return null;
  const [{ store, seller }, { link, qrSvg }, { data: kit }] = await Promise.all([
    header(q.store_id, q.handled_by),
    linkAndQr(q.receipt_token),
    q.product_id ? db.from("products").select("name").eq("id", q.product_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const kwp = q.system_kwp != null ? `${String(q.system_kwp).replace(".", ",")} kWp` : null;
  const desc = ["Sistema de energia solar", kwp, (kit as { name: string } | null)?.name].filter(Boolean).join(" · ");
  return {
    link,
    qrSvg,
    phone: q.whatsapp,
    customerName: q.name,
    data: {
      store,
      items: [{ code: "1", desc, qty: 1, unitCents: q.closed_cents, totalCents: q.closed_cents }],
      feeCents: 0,
      grossCents: q.closed_cents,
      discountCents: 0,
      totalCents: q.closed_cents,
      payment: payLabel(q.paid_with, q.paid_installments),
      ref: `Orçamento: ${q.code ?? ""}${q.invoice_number ? ` · NF ${q.invoice_number}` : ""}${q.closed_at ? ` · fechado em ${fmtDate(q.closed_at, "")}` : ""}`,
      seller,
      customer: {
        name: q.name,
        address: [q.address, [q.city, q.state].filter(Boolean).join("/")].filter(Boolean).join(", ") || null,
        doc: null,
        phone: q.whatsapp ? formatWhatsapp(q.whatsapp) : null,
      },
      issuedAt: fmtDateTime(new Date().toISOString()),
    },
  };
}

/** Link do WhatsApp com o comprovante digital (para o número do cliente; sem número, escolhe o contato). */
export function whatsappShare(r: LoadedReceipt) {
  const digits = (r.phone ?? "").replace(/\D/g, "");
  const to = digits ? (digits.startsWith("55") ? digits : `55${digits}`) : "";
  const first = r.customerName?.trim().split(/\s+/)[0] ?? "";
  const text = `Olá${first ? `, ${first}` : ""}! Aqui está o comprovante da sua compra na ${r.data.store.legalName}: ${r.link}`;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
