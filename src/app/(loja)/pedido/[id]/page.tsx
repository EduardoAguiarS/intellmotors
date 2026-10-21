import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { formatCep } from "@/lib/cep";
import { ORDER_STATUS, PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { STORE, waLink } from "@/lib/store";
import { CheckoutSteps } from "@/components/store/checkout-steps";

export const metadata = { title: "Pedido" };

type Order = {
  id: string;
  number: number;
  status: string;
  delivery: "delivery" | "pickup";
  payment_method: PaymentMethod | null;
  address: { cep?: string; street?: string; number?: string; complement?: string | null; district?: string | null; city?: string; state?: string; pickup?: boolean };
  subtotal_cents: number;
  discount_cents: number;
  pix_discount_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  reserved_until: string | null;
  created_at: string;
  items: { id: string; product_name: string; variant_name: string; unit_price_cents: number; quantity: number }[];
};

const fmtDate = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  const { id } = await params;
  if (!user) redirect(`/entrar?next=/pedido/${id}`);

  // RLS: o cliente só enxerga os próprios pedidos
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select(
      "id, number, status, delivery, payment_method, address, subtotal_cents, discount_cents, pix_discount_cents, delivery_fee_cents, total_cents, reserved_until, created_at, items:order_items(id, product_name, variant_name, unit_price_cents, quantity)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const o = data as unknown as Order;

  const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "neutral" };
  const awaiting = o.status === "awaiting_payment";
  const toneCls = {
    ok: "bg-green/10 text-green", warn: "bg-amber/10 text-amber", bad: "bg-red/10 text-red", info: "bg-blue/10 text-blue", neutral: "bg-line-2 text-ink-2",
  }[st.tone];

  const waText =
    `Olá! Fiz o pedido #${o.number} no site (${brl(o.total_cents)}, ${o.payment_method ? PAYMENT_LABEL[o.payment_method] : ""}).\n` +
    o.items.map((i) => `• ${i.quantity}x ${i.product_name}${i.variant_name !== "Padrão" ? ` (${i.variant_name})` : ""}`).join("\n");

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <CheckoutSteps step={awaiting ? 3 : 4} />

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Pedido criado em {fmtDate(o.created_at)}</p>
                <h1 className="font-display text-2xl font-bold">Pedido #{o.number}</h1>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${toneCls}`}>{st.label}</span>
            </div>

            {awaiting && o.payment_method === "seller_direct" && (
              <div className="mt-5 rounded-2xl bg-brand-50 p-5 text-sm text-ink-2">
                <b className="text-ink">Seu pedido está reservado.</b> Os itens ficam separados para você
                {o.reserved_until && <> até <b>{fmtDate(o.reserved_until)}</b></>}. Fale com a loja para combinar o pagamento
                (maquininha, transferência ou financiamento).
                <a
                  href={waLink(waText)}
                  target="_blank"
                  rel="noopener"
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] py-3 text-sm font-semibold text-white sm:w-auto sm:px-6"
                >
                  💬 Combinar pelo WhatsApp
                </a>
              </div>
            )}

            {awaiting && o.payment_method !== "seller_direct" && (
              <div className="mt-5 rounded-2xl border-[1.5px] border-dashed border-[#d3d7df] bg-bg p-5 text-sm text-muted">
                <b className="text-ink">Pagamento via {o.payment_method ? PAYMENT_LABEL[o.payment_method] : "Mercado Pago"}</b>
                <p className="mt-1">
                  Aqui vai aparecer o {o.payment_method === "mercadopago_pix" ? "QR Code do Pix" : "formulário do cartão"} do Mercado Pago (próxima etapa
                  do desenvolvimento). O estoque está reservado
                  {o.reserved_until && <> até <b className="text-ink">{fmtDate(o.reserved_until)}</b></>}.
                </p>
              </div>
            )}

            {(o.status === "expired" || o.status === "cancelled") && (
              <p className="mt-5 rounded-2xl bg-red/10 p-4 text-sm text-[#7a1f23]">
                Este pedido não foi pago a tempo e a reserva foi liberada. Se ainda quiser os produtos, é só montar o carrinho de novo.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-white p-6">
            <h2 className="font-display text-lg font-bold">Itens</h2>
            <table className="mt-3 w-full text-sm">
              <tbody>
                {o.items.map((i) => (
                  <tr key={i.id} className="border-b border-line-2 last:border-0">
                    <td className="py-3">
                      <b>{i.product_name}</b>
                      <span className="block text-xs text-muted">
                        {i.quantity}x {brl(i.unit_price_cents)}
                        {i.variant_name !== "Padrão" && ` · ${i.variant_name}`}
                      </span>
                    </td>
                    <td className="py-3 text-right font-medium">{brl(i.unit_price_cents * i.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="rounded-2xl border border-line bg-white p-6 text-sm">
            <h2 className="font-display text-lg font-bold">{o.delivery === "pickup" ? "Retirada" : "Entrega"}</h2>
            {o.delivery === "pickup" ? (
              <p className="mt-2 text-ink-2">🏬 Retirar na loja: {STORE.address}. {STORE.hours}. Avisamos no WhatsApp quando estiver pronto.</p>
            ) : (
              <p className="mt-2 text-ink-2">
                🚚 {o.address.street}, {o.address.number}
                {o.address.complement && ` — ${o.address.complement}`}
                <br />
                {o.address.district && `${o.address.district} · `}
                {o.address.city}/{o.address.state} · CEP {formatCep(o.address.cep ?? "")}
              </p>
            )}
          </section>
        </div>

        <aside className="rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-[140px]">
          <h2 className="font-display text-lg font-bold">Valores</h2>
          <table className="mt-3 w-full text-sm">
            <tbody>
              <tr><td className="py-1.5 text-muted">Produtos</td><td className="py-1.5 text-right">{brl(o.subtotal_cents)}</td></tr>
              {o.discount_cents > 0 && (
                <tr><td className="py-1.5 text-muted">Cupom</td><td className="py-1.5 text-right text-green">− {brl(o.discount_cents)}</td></tr>
              )}
              {o.pix_discount_cents > 0 && (
                <tr><td className="py-1.5 text-muted">Desconto Pix</td><td className="py-1.5 text-right text-green">− {brl(o.pix_discount_cents)}</td></tr>
              )}
              <tr>
                <td className="py-1.5 text-muted">Entrega</td>
                <td className="py-1.5 text-right">{o.delivery_fee_cents ? brl(o.delivery_fee_cents) : "Grátis"}</td>
              </tr>
              <tr className="border-t border-line-2">
                <td className="pt-3 font-bold">Total</td>
                <td className="font-display pt-3 text-right text-[22px] font-extrabold">{brl(o.total_cents)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-right text-[13px] text-muted">{o.payment_method ? PAYMENT_LABEL[o.payment_method] : ""}</p>
          <a
            href={waLink(waText)}
            target="_blank"
            rel="noopener"
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-line py-3 text-sm font-semibold hover:shadow-md"
          >
            💬 Dúvidas sobre o pedido
          </a>
          <Link href="/" className="mt-3 block text-center text-[13px] font-semibold text-muted hover:text-ink">
            Voltar para a loja
          </Link>
        </aside>
      </div>
    </div>
  );
}
