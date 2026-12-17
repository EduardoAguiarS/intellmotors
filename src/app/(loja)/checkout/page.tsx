import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { needsLegalAcceptance } from "@/lib/legal-consent";
import { isSiteStoreConfirmed } from "@/lib/site-store";
import { getCart, restoreCartFromRelease } from "@/lib/cart";
import { getSettings } from "@/lib/settings";
import { getOnlineStores, getSiteStore, storeContact } from "@/lib/site-store";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { isoToBr } from "@/lib/validators";
import { formatCep } from "@/lib/cep";
import { CheckoutSteps } from "@/components/store/checkout-steps";
import { CheckoutForm, type CheckoutProfile, type ReleaseInfo } from "@/components/store/checkout-form";
import { quoteCheckout } from "./actions";

export const metadata = { title: "Finalizar compra" };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ liberacao?: string }> }) {
  const user = await getUser();
  if (!user) redirect("/entrar?next=/checkout");
  if (await needsLegalAcceptance(user.id)) redirect("/aceitar-termos?next=/checkout");
  // loja confirmada antes de pagar (ROADMAP A3): volta para a sacola com a janela aberta
  if (!(await isSiteStoreConfirmed())) redirect("/carrinho?loja=confirmar");
  const { liberacao } = await searchParams;

  // link de liberação com carrinho vazio: restaura os itens combinados e recarrega
  if (liberacao && (await restoreCartFromRelease(user.id, liberacao))) redirect(`/checkout?liberacao=${encodeURIComponent(liberacao)}`);

  // getCart também deixa o carrinho marcado com a loja do site (o pedido sai dela)
  const [cart, settings, siteStore, onlineStores] = await Promise.all([getCart(), getSettings(), getSiteStore(), getOnlineStores()]);
  const store = storeContact(siteStore);
  if (!cart.lines.length || cart.lines.some((l) => l.problem)) redirect("/carrinho");

  const supabase = await createClient();
  const { data: p } = await supabase
    .from("profiles")
    .select("full_name, whatsapp, phone_is_whatsapp, cpf, birth_date, cep, street, number, complement, district, city, state")
    .eq("id", user.id)
    .maybeSingle();

  // link de liberação: só vale se a solicitação for deste cliente
  let release: ReleaseInfo | null = null;
  if (liberacao) {
    const { data } = await createServiceClient()
      .from("sale_release_tokens")
      .select("token, delivery_fee_cents, expires_at, used_at, request:sale_release_requests!inner(cep, city, state, user_id, status)")
      .eq("token", liberacao)
      .maybeSingle();
    const t = data as unknown as {
      token: string; delivery_fee_cents: number; expires_at: string; used_at: string | null;
      request: { cep: string; city: string | null; state: string | null; user_id: string; status: string };
    } | null;
    if (t && t.request.user_id === user.id) {
      release = {
        token: t.token,
        cep: formatCep(t.request.cep),
        city: t.request.city ? `${t.request.city}/${t.request.state}` : null,
        feeCents: t.delivery_fee_cents,
        expiresAt: t.expires_at,
        valid: !t.used_at && new Date(t.expires_at) > new Date() && t.request.status === "released",
      };
    }
  }

  const profile: CheckoutProfile = {
    full_name: p?.full_name ?? "",
    whatsapp: p?.whatsapp ?? "",
    phone_is_whatsapp: (p as { phone_is_whatsapp?: boolean } | null)?.phone_is_whatsapp !== false,
    cpf: p?.cpf ?? "",
    birth: isoToBr(p?.birth_date),
    cep: release?.cep ?? (p?.cep ? formatCep(p.cep) : ""),
    street: p?.street ?? "",
    number: p?.number ?? "",
    complement: p?.complement ?? "",
    district: p?.district ?? "",
    city: p?.city ?? "",
    state: p?.state ?? "",
  };

  // formas de pagamento ligadas em Configurações → Pagamentos (0080); "combinar com o vendedor" sempre existe
  const online = { pix: settings.online_pix_enabled, card: settings.online_card_enabled };
  const firstPayment = online.pix ? "mercadopago_pix" : online.card ? "mercadopago_card" : "seller_direct";

  const initialQuote = await quoteCheckout({
    delivery: "delivery",
    payment: firstPayment,
    cep: profile.cep || null,
    coupon: null,
    token: release?.valid ? release.token : null,
  });

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <CheckoutSteps step={2} links={{ 1: "/carrinho" }} />
      <Link href="/carrinho" className="-mt-2 mb-4 inline-block text-[13px] font-semibold text-muted hover:text-ink">
        ← Voltar ao carrinho
      </Link>
      <CheckoutForm
        profile={profile}
        email={user.email}
        lines={cart.lines.map((l) => ({
          id: l.variantId,
          name: l.productName,
          variant: l.variantName,
          quantity: l.quantity,
          total: l.unitPrice * l.quantity,
          image: l.image,
        }))}
        release={release}
        initialQuote={initialQuote}
        sellerDirectHours={settings.seller_direct_hours}
        online={online}
        storeAddress={store.address}
        storeName={onlineStores.length > 1 ? store.name : null}
      />
    </div>
  );
}
