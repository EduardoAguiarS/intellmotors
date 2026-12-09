import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { brl, fmtDateTime } from "@/lib/format";
import { formatCep } from "@/lib/cep";
import { ORDER_STATUS, PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { waLink } from "@/lib/store";
import { getStoreById, storeContact } from "@/lib/site-store";
import { SLA_HOURS } from "@/lib/support";
import { CheckoutSteps } from "@/components/store/checkout-steps";
import { CrossAreaCard } from "@/components/store/cross-area";
import { CardPaymentForm, PixPayment } from "@/components/store/payment-panel";
import { SubmitButton } from "@/components/admin/submit-button";
import { changePaymentMethod } from "./actions";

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
  paid_at: string | null;
  store_id: string;
  max_installments: number | null;
  customer: { name?: string; cpf?: string } | null;
  items: { id: string; product_name: string; variant_name: string; unit_price_cents: number; quantity: number; variant: { product: { slug: string } | null } | null }[];
  payments: { status: string; provider_data: { pix?: { qr_code: string; qr_code_base64: string | null; ticket_url: string | null } | null } | null; created_at: string }[];
};

const fmtDate = (iso: string) => fmtDateTime(iso); // horário de Brasília sempre

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  const { id } = await params;
  if (!user) redirect(`/entrar?next=/pedido/${id}`);

  // RLS: o cliente só enxerga os próprios pedidos
  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select(
      "id, number, status, delivery, payment_method, address, subtotal_cents, discount_cents, pix_discount_cents, delivery_fee_cents, total_cents, reserved_until, created_at, paid_at, store_id, max_installments, customer, items:order_items(id, product_name, variant_name, unit_price_cents, quantity, variant:product_variants(product:products(slug))), payments(status, provider_data, created_at)"
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const o = data as unknown as Order;
  // multiloja: WhatsApp, endereço e horário são SEMPRE da loja do pedido (mesmo que o cliente troque de loja depois)
  const store = storeContact(await getStoreById(o.store_id));

  // já existe chamado em andamento sobre este pedido? (mostra o atalho em vez de abrir outro)
  const { data: openTicket } = await supabase
    .from("support_tickets")
    .select("id, number")
    .eq("order_id", o.id)
    .eq("user_id", user.id)
    .neq("status", "resolved")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "neutral" };
  const lastPix =
    [...(o.payments ?? [])]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .find((p) => p.status === "pending" && p.provider_data?.pix)?.provider_data?.pix ?? null;
  const awaiting = o.status === "awaiting_payment";
  const toneCls = {
    // info: azul escuro no texto (o azul da logo puro é claro demais para letra sobre fundo claro)
    ok: "bg-green/10 text-green", warn: "bg-amber/10 text-amber", bad: "bg-red/10 text-red", info: "bg-blue-50 text-blue-700", neutral: "bg-line-2 text-ink-2",
  }[st.tone];

  const waText =
    `Olá! Fiz o pedido #${o.number} no site (${brl(o.total_cents)}, ${o.payment_method ? PAYMENT_LABEL[o.payment_method] : ""}).\n` +
    o.items.map((i) => `• ${i.quantity}x ${i.product_name}${i.variant_name !== "Padrão" ? ` (${i.variant_name})` : ""}`).join("\n");

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <CheckoutSteps step={o.status === "awaiting_payment" ? 3 : 4} />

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
                  href={waLink(waText, store.whatsapp)}
                  target="_blank"
                  rel="noopener"
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] py-3 text-sm font-semibold text-white sm:w-auto sm:px-6"
                >
                  💬 Combinar pelo WhatsApp
                </a>
              </div>
            )}

            {awaiting && o.payment_method === "mercadopago_pix" && (
              <div className="mt-5">
                <PixPayment orderId={o.id} totalCents={o.total_cents} reservedUntil={o.reserved_until} initialPix={lastPix} />
              </div>
            )}

            {awaiting && o.payment_method === "mercadopago_card" && (
              <div className="mt-5">
                <CardPaymentForm
                  orderId={o.id}
                  totalCents={o.total_cents}
                  maxInstallments={o.max_installments ?? 12}
                  email={user.email}
                  holder={{ name: o.customer?.name ?? null, cpf: o.customer?.cpf ?? null }}
                />
                {o.reserved_until && (
                  <p className="mt-2 text-xs text-muted">Itens reservados até {fmtDate(o.reserved_until)}.</p>
                )}
              </div>
            )}

            {awaiting && (
              <form action={changePaymentMethod.bind(null, o.id)} className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                <span>Quer pagar de outro jeito ou mudar algo no pedido?</span>
                <SubmitButton
                  confirm={`Desfazer o pedido #${o.number} e voltar ao checkout? Os itens voltam para o seu carrinho${o.payment_method === "mercadopago_pix" ? " e o QR Code deste Pix deixa de valer: não pague ele depois." : "."}`}
                  pendingText="Voltando…"
                  className="font-semibold text-brand-700 underline"
                >
                  ← Trocar forma de pagamento
                </SubmitButton>
              </form>
            )}

            {o.status === "paid" && (
              <div className="mt-5 rounded-2xl bg-green/10 p-5 text-sm text-[#0f5132]">
                <b className="text-base">🎉 Pagamento confirmado!</b>
                {o.paid_at && <> Recebido em {fmtDate(o.paid_at)}.</>}
                <p className="mt-1">
                  {o.delivery === "pickup"
                    ? "Vamos separar seus itens e avisar no WhatsApp quando estiverem prontos para retirada."
                    : "Vamos separar seus itens e avisar no WhatsApp quando saírem para entrega."}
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
                      {/* item leva à página do produto (09/12/2026) */}
                      {i.variant?.product?.slug ? (
                        <Link href={`/produto/${i.variant.product.slug}`} className="font-bold hover:text-brand-700 hover:underline">
                          {i.product_name}
                        </Link>
                      ) : (
                        <b>{i.product_name}</b>
                      )}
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
              <p className="mt-2 text-ink-2">🏬 Retirar na loja: {store.address}. {store.hours}. Avisamos no WhatsApp quando estiver pronto.</p>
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
          {/* só depois do pagamento confirmado: nunca distrai quem ainda vai pagar */}
          {o.status === "paid" && <CrossAreaCard to="solar" lead="Enquanto o seu pedido é separado" />}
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
          {/* ajuda com o pedido: o cliente escolhe o canal */}
          <div className="mt-6 border-t border-line-2 pt-5">
            <b className="block text-[14px]">Precisa de ajuda com este pedido?</b>
            {openTicket ? (
              <Link
                href={`/suporte/${openTicket.id}`}
                className="mt-3 flex items-center gap-3 rounded-2xl bg-brand-50 px-4 py-3 transition hover:shadow-md"
              >
                <span className="text-[20px]">🛠️</span>
                <span className="min-w-0 flex-1 text-[13.5px]">
                  <b className="block text-brand-700">Chamado #{openTicket.number} em andamento</b>
                  <span className="text-muted">Ver a conversa e responder</span>
                </span>
                <span className="text-brand-700">›</span>
              </Link>
            ) : (
              <Link
                href={`/suporte?tipo=question&pedido=${o.id}`}
                className="mt-3 flex items-center gap-3 rounded-2xl border border-line px-4 py-3 transition hover:shadow-md"
              >
                <span className="text-[20px]">🛠️</span>
                <span className="min-w-0 flex-1 text-[13.5px]">
                  <b className="block">Abrir um chamado</b>
                  <span className="text-muted">Fica registrado · resposta em até {SLA_HOURS} h</span>
                </span>
                <span className="text-muted">›</span>
              </Link>
            )}
            <a
              href={waLink(waText, store.whatsapp)}
              target="_blank"
              rel="noopener"
              className="mt-2 flex items-center gap-3 rounded-2xl border border-line px-4 py-3 transition hover:shadow-md"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25D366] text-[14px] text-white">💬</span>
              <span className="min-w-0 flex-1 text-[13.5px]">
                <b className="block">Conversar no WhatsApp</b>
                <span className="text-muted">Já vai com o número e os itens do pedido</span>
              </span>
              <span className="text-muted">›</span>
            </a>
          </div>
          <Link href="/" className="mt-3 block text-center text-[13px] font-semibold text-muted hover:text-ink">
            Voltar para a loja
          </Link>
        </aside>
      </div>
    </div>
  );
}
