import Link from "next/link";
import { getCart, type CartLine } from "@/lib/cart";
import { brl } from "@/lib/format";
import { waLink } from "@/lib/store";
import { getOnlineStores, getSiteContact } from "@/lib/site-store";
import { interestFreeOffer, maxInstallmentsFor } from "@/lib/payment";
import { SubmitButton } from "@/components/admin/submit-button";
import { CheckoutSteps } from "@/components/store/checkout-steps";
import { removeCartItem, setCartQty } from "../actions";

export const metadata = { title: "Carrinho" };

const lineLabel = (l: CartLine) => `${l.productName}${l.variantName !== "Padrão" ? ` (${l.variantName})` : ""}`;

export default async function CarrinhoPage() {
  // multiloja: o carrinho é da loja que o site está mostrando (estoque, WhatsApp e retirada dela)
  const [cart, contact, onlineStores] = await Promise.all([getCart(), getSiteContact(), getOnlineStores()]);
  const multiStore = onlineStores.length > 1;

  if (!cart.lines.length) {
    return (
      <div className="mx-auto max-w-[1240px] px-6">
        <CheckoutSteps step={1} />
        <div className="rounded-3xl border border-line bg-white px-6 py-20 text-center">
          <div className="text-5xl">🛒</div>
          <h1 className="font-display mt-4 text-2xl font-bold">Seu carrinho está vazio</h1>
          <p className="mt-1 text-muted">Que tal dar uma olhada nos patinetes e motos elétricas?</p>
          <Link href="/catalogo" className="mt-6 inline-flex rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-600">
            Ver produtos
          </Link>
        </div>
      </div>
    );
  }

  const blocking = cart.lines.some((l) => l.problem);
  const steps = <CheckoutSteps step={1} links={blocking ? {} : { 2: "/checkout" }} />;
  const offer = interestFreeOffer(cart.subtotal, cart.rules);
  const maxInst = maxInstallmentsFor(cart.subtotal, cart.rules);
  const waText =
    "Olá! Quero fazer este pedido:\n" +
    cart.lines.map((l) => `• ${l.quantity}x ${lineLabel(l)} — ${brl(l.unitPrice * l.quantity)}`).join("\n") +
    `\nSubtotal: ${brl(cart.subtotal)}`;

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      {steps}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="rounded-2xl border border-line bg-white p-6">
          <h1 className="font-display text-lg font-bold">
            Carrinho · {cart.count} ite{cart.count === 1 ? "m" : "ns"}
          </h1>
          {multiStore && (
            <p className="mt-0.5 text-[13px] text-muted">
              🏬 Comprando em <b className="text-ink">{contact.name}</b>. Trocou de loja? O estoque abaixo já é o da loja escolhida.
            </p>
          )}

          {cart.lines.map((l) => (
            <div key={l.variantId} className="flex flex-wrap items-center gap-4 border-b border-line-2 py-4 last:border-0 sm:flex-nowrap">
              <Link
                href={`/produto/${l.productSlug}`}
                className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#f6f7f9] to-[#eceef2] text-3xl"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.image ? <img src={l.image} alt="" className="h-full w-full object-cover" /> : "🛴"}
              </Link>

              <div className="min-w-0 flex-1">
                <Link href={`/produto/${l.productSlug}`} className="font-semibold hover:text-brand-700">{l.productName}</Link>
                <div className="text-[13px] text-muted">
                  {l.variantName !== "Padrão" && <>{l.variantName} · </>}
                  {brl(l.unitPrice)} cada
                </div>
                {l.problem === "unavailable" && (
                  <p className="mt-1 text-[13px] font-medium text-red">
                    {multiStore ? `Esgotado em ${contact.name}. Remova ou troque de loja.` : "Indisponível no momento. Remova para continuar."}
                  </p>
                )}
                {l.problem === "insufficient" && (
                  <form action={setCartQty.bind(null, l.variantId, l.available)} className="mt-1 text-[13px] font-medium text-amber">
                    {multiStore ? `${contact.name} tem só ${l.available}.` : `Temos só ${l.available} em estoque.`}{" "}
                    <SubmitButton pendingText="Ajustando…" className="underline">Ajustar para {l.available}</SubmitButton>
                  </form>
                )}
              </div>

              <div className="inline-flex overflow-hidden rounded-xl border-[1.5px] border-line">
                <form action={setCartQty.bind(null, l.variantId, l.quantity - 1)}>
                  <SubmitButton pendingText="…" className="h-10 w-10 text-lg">−</SubmitButton>
                </form>
                <span className="flex w-10 items-center justify-center font-semibold">{l.quantity}</span>
                <form action={setCartQty.bind(null, l.variantId, l.quantity + 1)}>
                  {l.quantity >= l.available ? (
                    <button type="button" disabled className="h-10 w-10 text-lg text-line">+</button>
                  ) : (
                    <SubmitButton pendingText="…" className="h-10 w-10 text-lg">+</SubmitButton>
                  )}
                </form>
              </div>

              <div className="min-w-[100px] text-right">
                <b>{brl(l.unitPrice * l.quantity)}</b>
                {l.oldPrice && <div className="text-xs text-muted line-through">{brl(l.oldPrice * l.quantity)}</div>}
                <form action={removeCartItem.bind(null, l.variantId)}>
                  <SubmitButton pendingText="…" className="mt-1 text-xs font-medium text-muted hover:text-red">Remover</SubmitButton>
                </form>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-[140px]">
          <h2 className="font-display text-lg font-bold">Resumo</h2>
          <table className="mt-3 w-full text-sm">
            <tbody>
              <tr>
                <td className="py-2 text-muted">Produtos ({cart.count})</td>
                <td className="py-2 text-right">{brl(cart.subtotal)}</td>
              </tr>
              <tr>
                <td className="py-2 text-muted">Entrega</td>
                <td className="py-2 text-right text-muted">calculada no próximo passo</td>
              </tr>
              <tr className="border-t border-line-2">
                <td className="pt-3 font-bold">Subtotal</td>
                <td className="font-display pt-3 text-right text-[22px] font-extrabold">{brl(cart.subtotal)}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-1 space-y-0.5 text-right text-[13px] text-muted">
            {offer ? (
              <p className="font-semibold text-green">
                {offer.n}x de {brl(offer.each)} sem juros
                {maxInst > offer.n && <span className="font-normal text-muted"> · até {maxInst}x no cartão</span>}
              </p>
            ) : (
              maxInst >= 2 && <p>em até {maxInst}x no cartão</p>
            )}
            {cart.pixDiscount > 0 && (
              <p>
                ou <b className="text-ink">{brl(cart.subtotal - cart.pixDiscount)}</b> no Pix (economia de {brl(cart.pixDiscount)})
              </p>
            )}
          </div>

          {blocking ? (
            <p className="mt-5 rounded-xl bg-amber/10 px-3 py-2.5 text-[13px] text-[#6b4300]">
              Ajuste os itens marcados no carrinho para continuar.
            </p>
          ) : (
            <Link
              href="/checkout"
              className="mt-5 flex w-full justify-center rounded-full bg-brand py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_color-mix(in_srgb,var(--color-brand)_70%,transparent)] hover:bg-brand-600"
            >
              Continuar para entrega
            </Link>
          )}
          <a
            href={waLink(waText, contact.whatsapp)}
            target="_blank"
            rel="noopener"
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] py-3 text-sm font-semibold text-white"
          >
            💬 Pedir pelo WhatsApp
          </a>
          <Link href="/catalogo" className="mt-3 block text-center text-[13px] font-semibold text-muted hover:text-ink">
            ← Continuar comprando
          </Link>
          <p className="mt-4 text-center text-xs text-muted">
            🔒 Pagamento seguro{contact.pickup ? ` · retirada grátis em ${contact.address.split(" — ")[0]}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
