import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { CARD_SELECT, toCards } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { waLink } from "@/lib/store";
import { ProductGrid } from "@/components/store/product-card";
import { getOnlineStores, getSiteStore, storeContact } from "@/lib/site-store";
import { getPublicStore, mapLinks, stockMapFor } from "@/lib/store-pages";
import { chooseSiteStore } from "@/app/(loja)/actions";

/*
 * Página de cada loja (multiloja fase 3): endereço, mapa, horário, WhatsApp, pronta entrega DESTA loja e
 * os dados para busca local no Google (schema.org Store). Só lojas ativas que vendem pelo site.
 */

type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const store = await getPublicStore((await params).slug);
  if (!store) return { title: "Loja não encontrada" };
  const c = storeContact(store);
  return {
    title: `Loja em ${store.city}/${store.state}`,
    description: `Patinetes, motos, bikes e triciclos elétricos em ${store.city}/${store.state}. ${c.address}. ${c.hours}. Test drive, assistência e entrega com equipe própria.`,
    alternates: { canonical: `/lojas/${store.slug}` },
  };
}

export default async function LojaPage({ params }: P) {
  const { slug } = await params;
  const store = await getPublicStore(slug);
  if (!store) notFound();

  const c = storeContact(store);
  const [stores, current, settings, stock] = await Promise.all([getOnlineStores(), getSiteStore(), getSettings(), stockMapFor(store)]);
  const multi = stores.length > 1;
  const isCurrent = current?.id === store.id;

  // pronta entrega NESTA loja: ofertas primeiro, depois os mais novos
  const supabase = await createClient();
  const { data } = await supabase.from("products").select(CARD_SELECT).eq("active", true).limit(500);
  const ready = toCards(data, settings, stock)
    .filter((p) => !p.soldOut)
    .sort((a, b) => b.off - a.off || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 12);

  const maps = mapLinks(store);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: store.name,
    url: `${site}/lojas/${store.slug}`,
    telephone: `+${c.whatsapp}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: [store.street, store.number].filter(Boolean).join(", ") || undefined,
      addressLocality: store.city,
      addressRegion: store.state,
      postalCode: store.cep ?? undefined,
      addressCountry: "BR",
    },
    description: `Mobilidade elétrica em ${store.city}/${store.state}. Horário: ${c.hours}.`,
  };

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <div className="mt-6 text-[13px] text-muted">
        <Link href="/" className="hover:text-ink">Início</Link> ›{" "}
        <Link href="/lojas" className="hover:text-ink">Lojas</Link> › {store.city}
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(30px,4vw,46px)] font-semibold leading-[1.05]">{store.name}</h1>
          <p className="mt-2 max-w-xl text-[16px] text-muted">
            Patinetes, motos, bikes e triciclos elétricos em {store.city}/{store.state}.
          </p>
        </div>
        {multi &&
          (isCurrent ? (
            <span className="rounded-full bg-brand-50 px-4 py-2 text-[14px] font-semibold text-brand-700">✓ Esta é a sua loja no site</span>
          ) : (
            <form action={chooseSiteStore}>
              <input type="hidden" name="store" value={store.id} />
              <input type="hidden" name="next" value={`/lojas/${store.slug}`} />
              <button className="rounded-full bg-ink px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-black">
                Comprar nesta loja
              </button>
            </form>
          ))}
      </div>

      <div className="mt-8 grid items-start gap-5 lg:grid-cols-[380px_1fr]">
        <div className="rounded-[28px] bg-white p-6">
          <h2 className="font-display text-[19px] font-semibold">Endereço e horário</h2>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-2">📍 {c.address}</p>
          <p className="mt-2 text-[15px] text-ink-2">🕘 {c.hours}</p>
          <p className="mt-2 text-[15px] text-ink-2">💬 WhatsApp {c.whatsappDisplay}</p>
          {store.phone && <p className="mt-2 text-[15px] text-ink-2">📞 {store.phone}</p>}
          {c.pickup && <p className="mt-2 text-[15px] text-ink-2">🛍️ Retirada grátis na loja</p>}

          <div className="mt-6 flex flex-wrap gap-2">
            <a
              href={waLink(`Olá! Vim pela página da ${store.name} no site.`, c.whatsapp)}
              target="_blank"
              rel="noopener"
              className="inline-flex rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-black"
            >
              Chamar no WhatsApp
            </a>
            <a
              href={maps.directions}
              target="_blank"
              rel="noopener"
              className="inline-flex rounded-full border border-line px-5 py-2.5 text-[14px] font-semibold transition hover:shadow-md"
            >
              Como chegar
            </a>
          </div>
        </div>

        <div className="overflow-hidden rounded-[28px] bg-white">
          <iframe
            src={maps.embed}
            title={`Mapa: ${store.name}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="block h-[320px] w-full border-0 lg:h-[360px]"
          />
        </div>
      </div>

      <section className="pt-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-[clamp(26px,3.2vw,34px)] font-semibold leading-tight">Pronta entrega nesta loja</h2>
            {multi && !isCurrent && (
              <p className="mt-1 text-[13.5px] text-muted">
                Para comprar com o estoque desta loja pelo site, toque em <b>Comprar nesta loja</b>.
              </p>
            )}
          </div>
          <Link href="/catalogo" className="pb-1 text-[14px] font-medium hover:text-brand-700">Ver catálogo completo →</Link>
        </div>
        {ready.length === 0 ? (
          <p className="rounded-3xl bg-white px-6 py-12 text-center text-sm text-muted">
            Nenhum produto em estoque agora. Fale com a loja pelo WhatsApp para encomendar.
          </p>
        ) : (
          <ProductGrid products={ready} />
        )}
      </section>

      <section className="mt-12 overflow-hidden rounded-[28px] bg-brand p-8 text-[#14161A] sm:p-12">
        <h2 className="font-display max-w-xl text-[clamp(28px,4vw,44px)] font-semibold leading-[1.02]">Teste antes de comprar.</h2>
        <p className="mt-3 max-w-md text-[16px] text-[#14161A]/75">
          Venha à loja de {store.city}, suba e dê uma volta. Agende o horário pelo WhatsApp, sem compromisso.
        </p>
        <a
          href={waLink(`Olá! Quero agendar um test drive na loja de ${store.city}.`, c.whatsapp)}
          target="_blank"
          rel="noopener"
          className="mt-6 inline-flex rounded-full bg-[#14161A] px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-black"
        >
          Agendar test drive
        </a>
      </section>
    </div>
  );
}
