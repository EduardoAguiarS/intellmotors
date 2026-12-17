import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  SPECS, discountPct, effectivePrice, formatSpec, publicImageUrl, sortImages, type ImageRow, type Specs, type VariantRow,
} from "@/lib/products";
import { currentOrigin } from "@/lib/origin";
import { getSettings } from "@/lib/settings";
import { PRODUCT_PAYMENT_COLUMNS, rulesFor, type ProductPaymentOverrides } from "@/lib/payment";
import { Gallery } from "@/components/store/gallery";
import { VariantProvider } from "@/components/store/variant-context";
import { ProductBuy, type BuyVariant } from "@/components/store/product-buy";
import { SolarKitCta } from "@/components/store/solar-kit-cta";
import { KitDetails } from "@/components/store/kit-details";
import { getKitParts } from "@/lib/kit-public";
import { localProduction, regionOfUF, specNumber } from "@/lib/kit";
import { getSiteStore } from "@/lib/site-store";
import { CrossAreaCard } from "@/components/store/cross-area";
import { ALL_SPECS } from "@/lib/products";
import { CepCheck } from "@/components/store/cep-check";
import { SpecMeter } from "@/components/store/spec-meter";
import { metersOf, specScaleOf } from "@/lib/catalog";
import { CardIcon, PinIcon, TruckIcon, WrenchIcon } from "@/components/store/icons";
import { BinhoNote } from "@/components/store/binho";
import { ShareButton } from "@/components/store/share-button";
import { brl } from "@/lib/format";
import { getDefaultWarranty } from "@/lib/settings";
import { STORE } from "@/lib/store";
import { getOnlineStores, getSiteContact, getSiteStockMap, otherStoresStock, withStoreStock } from "@/lib/site-store";
import { chooseSiteStore } from "@/app/(loja)/actions";

type Product = ProductPaymentOverrides & {
  free_shipping: boolean;
  shipping_extra_cents: number;
  id: string;
  code: number;
  name: string;
  slug: string;
  brand: string | null;
  description: string | null;
  specs: unknown;
  binho_pick: boolean | null;
  binho_note: string | null;
  warranty: string | null;
  video_path: string | null;
  category: { name: string; slug: string; area?: string | null } | null;
  variants: VariantRow[];
  images: (ImageRow & { variant_id: string | null })[];
};

const getProduct = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select(
      `id, code, name, slug, brand, description, specs, free_shipping, shipping_extra_cents, binho_pick, binho_note, warranty, quote_only, video_path, ${PRODUCT_PAYMENT_COLUMNS}, category:categories(name, slug, area), variants:product_variants(id, name, sku, price_cents, promo_price_cents, stock, reserved, min_stock, active), images:product_images(id, storage_path, sort_order, alt, variant_id)`
    )
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  return data as unknown as Product | null;
});

type Params = { params: Promise<{ slug: string }>; searchParams?: Promise<{ v?: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return { title: "Produto não encontrado" };
  // a imagem da prévia vem de opengraph-image.tsx (foto + preço + selo do Binho)
  const description = p.description?.slice(0, 155) ?? undefined;
  return {
    title: p.name,
    description,
    openGraph: { title: p.name, description, type: "website", siteName: "Intellsolar Motors" },
  };
}

export default async function ProdutoPage({ params, searchParams }: Params) {
  const { slug } = await params;
  // ?v=<id da variação>: abre já na opção escolhida (usado no aviso "voltou ao estoque")
  const { v: wantedVariant } = (await searchParams) ?? {};
  const supabase = await createClient();
  const [p, user, settings, { data: allSpecs }, origin, stockMap, contact, onlineStores] = await Promise.all([
    getProduct(slug),
    getUser(),
    getSettings(),
    supabase.from("products").select("specs").eq("active", true),
    currentOrigin(),
    // multiloja: saldo e contato da loja que o site está mostrando
    getSiteStockMap(),
    getSiteContact(),
    getOnlineStores(),
  ]);
  const multiStore = onlineStores.length > 1;
  if (!p) notFound();
  // medidores em escala com o catálogo (o maior valor da loja = barra cheia)
  const meters = metersOf((p.specs ?? {}) as Record<string, string | number>, specScaleOf((allSpecs ?? []) as { specs: Record<string, string | number> | null }[]));
  const rules = rulesFor(settings, p);

  const variants = withStoreStock(p.variants.filter((v) => v.active !== false), stockMap).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  if (!variants.length) notFound();

  const buyVariants: BuyVariant[] = variants.map((v) => ({
    id: v.id,
    name: v.name,
    price: effectivePrice(v),
    oldPrice: v.promo_price_cents ? v.price_cents : null,
    off: discountPct(v),
    available: Math.max(0, v.stock - v.reserved),
  }));
  const def = buyVariants.find((v) => v.id === wantedVariant) ?? buyVariants.find((v) => v.available > 0) ?? buyVariants[0];
  // produto em outra loja (08/12/2026): as opções que acabaram aqui e têm saldo em outra loja do site
  const siteStoreId = (await getSiteStore())?.id ?? null;
  const missing = buyVariants.filter((v) => v.available <= 0).map((v) => v.id);
  const elsewhere = multiStore && missing.length ? await otherStoresStock(missing, onlineStores.filter((s) => s.id !== siteStoreId)) : [];
  const images = sortImages(p.images).map((i) => ({ src: publicImageUrl(i.storage_path), variantId: i.variant_id }));

  // garantia do produto ou a padrão da loja (0047, ROADMAP F1)
  const garantia = fmtWarranty(p.warranty || (await getDefaultWarranty()));
  // área solar (ou "só orçamento"): sem sacola, sem frete; o botão abre o orçamento com o kit (ROADMAP A2/B2)
  const isSolar = p.category?.area === "solar";
  const quote = isSolar || !!(p as { quote_only?: boolean | null }).quote_only;
  // kit solar: peças da composição (o que vem no kit, produção por região, ficha de cada peça)
  const kitParts = isSolar ? await getKitParts(p.id) : [];
  // produção: a loja que o site mostra define o destaque (geração medida > irradiação da cidade > região) (0063)
  const kitKwp = specNumber((p.specs as Record<string, unknown> | null)?.potencia_kwp);
  const kitStore = kitParts.length ? await getSiteStore() : null;
  const specs = (p.specs ?? {}) as Specs;
  const specRows = ALL_SPECS.filter((s) => specs[s.key] !== undefined && specs[s.key] !== "").map((s) => ({
    key: s.key,
    label: s.name,
    value: formatSpec(specs[s.key], s.unit),
  }));

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <div className="mt-6 text-[13px] text-muted">
        <Link href={isSolar ? "/energia-solar" : "/"} className="hover:text-ink">Início</Link>
        {p.category && (
          <>
            {" › "}
            <Link href={`/catalogo?categoria=${p.category.slug}`} className="hover:text-ink">{p.category.name}</Link>
          </>
        )}
        {p.brand && <> › {p.brand}</>}
      </div>

      <VariantProvider defaultId={def.id}>
      {/*
        Ordem no celular: galeria → compra → detalhes.
        No computador: galeria e detalhes na coluna da esquerda, compra fixa na direita.
      */}
      {/* grid-cols-1 (= minmax(0,1fr)) e min-w-0: uma palavra/link longo na descrição não alarga a página no celular */}
      <div className="mt-4 grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6">
        <div className="min-w-0 rounded-[28px] bg-white p-5 sm:p-8 lg:col-start-1 lg:row-start-1">
          <Gallery images={images} name={p.name} video={p.video_path ? publicImageUrl(p.video_path) : null} />
        </div>

        <div className="min-w-0 rounded-[28px] bg-white p-6 sm:p-8 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            {p.brand && <span className="font-semibold text-brand-700">{p.brand}</span>}
            {p.category && <span className="text-muted">{p.category.name}</span>}
            {p.free_shipping && (
              <span className="inline-flex items-center gap-1 rounded-full bg-green/10 px-2.5 py-0.5 text-xs font-semibold text-green">
                <TruckIcon /> Frete grátis
              </span>
            )}
            <div className="ml-auto">
              <ShareButton
                url={`${origin}/produto/${p.slug}`}
                title={p.name}
                text={def.price > 0 ? `Olha esse ${p.name} na ${STORE.name}, por ${brl(def.price)}:` : `Olha esse ${p.name} na ${STORE.name}:`}
              />
            </div>
          </div>
          <h1 className="font-display mt-2 text-[28px] font-semibold leading-[1.1] [overflow-wrap:anywhere] sm:text-[36px]">{p.name}</h1>
          {/* código do produto: o cliente pode citar no WhatsApp ("quero o 1042") */}
          <p className="mt-1.5 text-[12.5px] text-muted">Cód. {p.code}</p>

          {/* recomendação do dono (antes do preço: é o que mais pesa para quem vem do Instagram) */}
          {p.binho_pick && <BinhoNote note={p.binho_note} />}

          {quote ? (
            <SolarKitCta slug={p.slug} name={p.name} price={def.price} oldPrice={def.oldPrice} solar={isSolar} />
          ) : (
          <div className="mt-4">
            <ProductBuy
              variants={buyVariants}
              defaultId={def.id}
              rules={rules}
              productName={p.name}
              productUrl={`${origin}/produto/${p.slug}`}
              userEmail={user?.email ?? null}
            />
            {/* produto em outra loja (08/12/2026): acabou aqui, mas tem em outra loja que vende pelo site */}
            {elsewhere.length > 0 && (
              <div className="mt-4 rounded-2xl bg-blue-50 p-4 text-[13.5px] text-blue-800">
                <p className="font-semibold">📍 Acabou nesta loja, mas tem em outra:</p>
                <ul className="mt-2 space-y-2">
                  {elsewhere.map((e) => {
                    const names = e.items
                      .map((it) => {
                        const v = buyVariants.find((x) => x.id === it.variantId);
                        return `${v && v.name !== "Padrão" ? `${v.name} ` : ""}(${it.available} un.)`;
                      })
                      .join(" · ");
                    return (
                      <li key={e.store.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <b>{e.store.name}</b> · {names}
                        </span>
                        <form action={chooseSiteStore}>
                          <input type="hidden" name="store" value={e.store.id} />
                          <input type="hidden" name="next" value={`/produto/${p.slug}?v=${e.items[0].variantId}`} />
                          <button className="rounded-full bg-blue-700 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-blue-800">
                            Comprar desta loja
                          </button>
                        </form>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs">A sacola passa a ser dessa loja (entrega ou retirada por ela).</p>
              </div>
            )}
          </div>
          )}

          {meters.length > 0 && (
            <div className="mt-6 space-y-4 rounded-[20px] bg-[#14161A] p-5">
              {meters.map((m) => <SpecMeter key={m.key} m={m} size="md" tone="dark" />)}
            </div>
          )}

          {/* kit/orçamento não tem frete nem CEP: sem esse bloco, sobravam duas linhas seguidas */}
          {!quote && (
            <>
              <hr className="my-5 border-line" />
              {multiStore && (
                <p className="mb-3 text-[13px] text-muted">
                  📍 Estoque e entrega de <b className="text-ink">{contact.name}</b>
                </p>
              )}
              <CepCheck freeShipping={p.free_shipping} extraCents={p.shipping_extra_cents} priceCents={def.price} pickupAddress={contact.address} />
            </>
          )}

          <hr className="my-5 border-line" />
          <ul className="space-y-2 text-[13px] text-muted">
            {/* garantias da loja: azul do logo (informação / confiança) */}
            {contact.pickup && !quote && (
              <li className="flex items-center gap-2">
                <PinIcon className="text-[16px] text-blue" /> Retirada grátis na loja{multiStore ? ` de ${contact.city}` : ""}
              </li>
            )}
            {!quote && (settings.online_pix_enabled || settings.online_card_enabled) && (
              <li className="flex items-center gap-2"><CardIcon className="text-[16px] text-blue" /> Pagamento seguro via Mercado Pago</li>
            )}
            <li className="flex items-center gap-2">
              <WrenchIcon className="text-[16px] text-blue" />
              <span>
                Assistência técnica própria{garantia ? ` e garantia de ${garantia}` : ""} ·{" "}
                <Link href="/suporte?tipo=maintenance" className="font-semibold text-blue-700 hover:underline">
                  Abrir chamado
                </Link>
              </span>
            </li>
          </ul>
        </div>

          {(p.description || specRows.length > 0) && (
            <div id="detalhes" className="min-w-0 scroll-mt-24 rounded-[28px] bg-white p-6 sm:p-9 lg:col-start-1 lg:row-start-2">
              {p.description && (
                <>
                  <h2 className="font-display text-[24px] font-semibold">Sobre o produto</h2>
                  <p className="mt-3 whitespace-pre-line text-[14.5px] leading-relaxed text-ink-2 [overflow-wrap:anywhere]">{p.description}</p>
                </>
              )}
              {specRows.length > 0 && (
                <>
                  <h2 className={`font-display text-[24px] font-semibold ${p.description ? "mt-9" : ""}`}>Especificações</h2>
                  <table className="mt-3 w-full text-sm">
                    <tbody>
                      {specRows.map((s) => (
                        <tr key={s.key} className="border-b border-line-2 last:border-0">
                          <td className="w-2/5 py-2.5 text-muted">{s.label}</td>
                          <td className="py-2.5 font-medium [overflow-wrap:anywhere]">{s.value}</td>
                        </tr>
                      ))}
                      <tr className="border-b border-line-2">
                        <td className="w-2/5 py-2.5 text-muted">Garantia</td>
                        <td className="py-2.5 font-medium">
                          {garantia} ·{" "}
                          <Link href="/garantia" className="font-normal text-blue-700 hover:underline">como funciona</Link>
                        </td>
                      </tr>
                      <tr>
                        <td className="w-2/5 py-2.5 text-muted">Código do produto</td>
                        <td className="py-2.5 font-medium">{p.code}</td>
                      </tr>
                    </tbody>
                  </table>
                </>
              )}
            </div>
          )}
      </div>
      </VariantProvider>
      {kitParts.length > 0 && (
        <KitDetails
          parts={kitParts}
          kwp={kitKwp}
          local={kitStore ? localProduction(kitKwp, kitStore) : null}
          highlightRegion={kitStore ? regionOfUF(kitStore.state) : null}
        />
      )}
      {/* conheça também (abaixo de tudo, longe do botão de comprar) */}
      <CrossAreaCard to={isSolar ? "mobilidade" : "solar"} lead="Conheça também" className="mt-5" />
    </div>
  );
}

/** Garantia digitada só com o número ("12") vira "12 meses"; textos completos ficam como estão. */
function fmtWarranty(w: string | null | undefined): string {
  const t = (w ?? "").trim();
  if (/^\d+$/.test(t)) return `${t} ${t === "1" ? "mês" : "meses"}`;
  return t;
}
