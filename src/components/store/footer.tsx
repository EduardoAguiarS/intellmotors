import Link from "next/link";
import { STORE, waLink } from "@/lib/store";
import { getCategories } from "@/lib/catalog";
import { BrandLogo } from "@/components/brand";
import { CookieBar, CookieSettingsLink } from "@/components/store/cookie-bar";
import { getOnlineStores, getSiteContact, getSiteStore } from "@/lib/site-store";
import { getSiteArea } from "@/lib/site-area";
import { getSettings } from "@/lib/settings";
import { paymentMethodsText } from "@/lib/payment";

export async function StoreFooter() {
  // contato e endereço da loja que o site está mostrando (multiloja, etapa 4a); link para a página dela (fase 3)
  const [categories, contact, store, stores, settings] = await Promise.all([
    getCategories(await getSiteArea()), getSiteContact(), getSiteStore(), getOnlineStores(), getSettings(),
  ]);
  return (
    <footer className="mt-24 bg-bg text-[12px] text-muted">
      <div className="mx-auto max-w-[1200px] px-5">
        <p className="border-b border-line py-4 leading-relaxed">
          Preços e condições válidos para compras no site.{settings.online_card_enabled ? " Parcelamento sem juros conforme o valor e o produto." : ""} Entrega pela equipe da
          loja nas áreas atendidas; fora delas, consulte pelo WhatsApp.
        </p>

        <Link href="/" aria-label="Intellsolar Motors, página inicial" className="mt-8 inline-flex">
          <BrandLogo />
        </Link>

        <div className="grid gap-8 py-8 sm:grid-cols-2 md:grid-cols-4">
          <div>
            <h4 className="mb-2.5 font-semibold text-ink">Comprar</h4>
            {categories.map((c) => (
              <Link key={c.id} href={`/catalogo?categoria=${c.slug}`} className="block py-1 hover:text-ink hover:underline">{c.name}</Link>
            ))}
            <Link href="/catalogo?ofertas=1" className="block py-1 hover:text-ink hover:underline">Ofertas</Link>
          </div>
          <div>
            <h4 className="mb-2.5 font-semibold text-ink">Sua conta</h4>
            <Link href="/como-comprar" className="block py-1 hover:text-ink hover:underline">Como comprar</Link>
            <Link href="/?tour=1" className="block py-1 hover:text-ink hover:underline">Fazer o tour</Link>
            <Link href="/conta" className="block py-1 hover:text-ink hover:underline">Meus pedidos</Link>
            <Link href="/conta#dados" className="block py-1 hover:text-ink hover:underline">Meus dados</Link>
            <Link href="/carrinho" className="block py-1 hover:text-ink hover:underline">Sacola</Link>
          </div>
          <div>
            <h4 className="mb-2.5 font-semibold text-ink">Atendimento</h4>
            <a href={waLink(`Olá! Vim pelo site da ${STORE.name}.`, contact.whatsapp)} target="_blank" rel="noopener" className="block py-1 hover:text-ink hover:underline">
              WhatsApp {contact.whatsappDisplay}
            </a>
            <a href={waLink("Olá! Quero agendar um test drive.", contact.whatsapp)} target="_blank" rel="noopener" className="block py-1 hover:text-ink hover:underline">
              Agendar test drive
            </a>
            <Link href="/suporte?tipo=maintenance" className="block py-1 hover:text-ink hover:underline">Assistência técnica</Link>
            <Link href="/suporte?tipo=warranty" className="block py-1 hover:text-ink hover:underline">Garantia</Link>
            <Link href="/suporte" className="block py-1 hover:text-ink hover:underline">Abrir um chamado</Link>
          </div>
          <div>
            <h4 className="mb-2.5 font-semibold text-ink">Visite a loja</h4>
            <p className="py-1">{contact.address}</p>
            <p className="py-1">{contact.hours}</p>
            <p className="py-1">{paymentMethodsText(settings)}</p>
            {store && (
              <Link href={`/lojas/${store.slug}`} className="block py-1 font-medium text-ink hover:underline">Como chegar e horários →</Link>
            )}
            {stores.length > 1 && (
              <Link href="/lojas" className="block py-1 hover:text-ink hover:underline">Todas as lojas</Link>
            )}
          </div>
        </div>

        {/* as duas áreas da loja, em todas as páginas */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line py-4">
          <span className="mr-1 font-semibold text-ink">Nossas áreas:</span>
          <Link href="/energia-solar" className="rounded-full bg-white px-3.5 py-1.5 font-medium text-ink ring-1 ring-line transition hover:ring-ink/30">☀️ Energia solar</Link>
          <Link href="/" className="rounded-full bg-white px-3.5 py-1.5 font-medium text-ink ring-1 ring-line transition hover:ring-ink/30">🛵 Mobilidade elétrica</Link>
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t border-line py-4">
          <span>Copyright © {new Date().getFullYear()} Intellsolar Motors.</span>
          {/* textos legais (ROADMAP F1) */}
          <nav className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/privacidade" className="hover:text-ink hover:underline">Privacidade</Link>
            <Link href="/termos" className="hover:text-ink hover:underline">Termos de uso</Link>
            <Link href="/trocas-e-devolucoes" className="hover:text-ink hover:underline">Trocas e devoluções</Link>
            <Link href="/garantia" className="hover:text-ink hover:underline">Garantia</Link>
            <CookieSettingsLink />
          </nav>
          <span>{contact.city}</span>
        </div>
      </div>
      {/* barra de cookies (LGPD): aparece até a pessoa escolher */}
      <CookieBar />
    </footer>
  );
}

// O flutuante virou componente de cliente (precisa saber a página atual para se esconder no checkout).
export { WhatsAppFloat } from "./whatsapp-float";
