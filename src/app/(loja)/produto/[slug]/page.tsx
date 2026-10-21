import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  SPECS, discountPct, effectivePrice, formatSpec, publicImageUrl, sortImages, type ImageRow, type Specs, type VariantRow,
} from "@/lib/products";
import { siteUrl } from "@/lib/store";
import { getSettings } from "@/lib/settings";
import { PRODUCT_PAYMENT_COLUMNS, rulesFor, type ProductPaymentOverrides } from "@/lib/payment";
import { Gallery } from "@/components/store/gallery";
import { ProductBuy, type BuyVariant } from "@/components/store/product-buy";
import { CepCheck } from "@/components/store/cep-check";

type Product = ProductPaymentOverrides & {
  free_shipping: boolean;
  shipping_extra_cents: number;
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  description: string | null;
  specs: unknown;
  category: { name: string; slug: string } | null;
  variants: VariantRow[];
  images: ImageRow[];
};

const getProduct = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select(
      `id, name, slug, brand, description, specs, free_shipping, shipping_extra_cents, ${PRODUCT_PAYMENT_COLUMNS}, category:categories(name, slug), variants:product_variants(id, name, sku, price_cents, promo_price_cents, stock, reserved, min_stock, active), images:product_images(id, storage_path, sort_order, alt)`
    )
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  return data as unknown as Product | null;
});

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return { title: "Produto não encontrado" };
  const cover = sortImages(p.images)[0];
  return {
    title: p.name,
    description: p.description?.slice(0, 155) ?? undefined,
    openGraph: cover ? { images: [publicImageUrl(cover.storage_path)] } : undefined,
  };
}

export default async function ProdutoPage({ params }: Params) {
  const { slug } = await params;
  const [p, user, settings] = await Promise.all([getProduct(slug), getUser(), getSettings()]);
  if (!p) notFound();
  const rules = rulesFor(settings, p);

  const variants = p.variants.filter((v) => v.active !== false).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  if (!variants.length) notFound();

  const buyVariants: BuyVariant[] = variants.map((v) => ({
    id: v.id,
    name: v.name,
    price: effectivePrice(v),
    oldPrice: v.promo_price_cents ? v.price_cents : null,
    off: discountPct(v),
    available: Math.max(0, v.stock - v.reserved),
  }));
  const def = buyVariants.find((v) => v.available > 0) ?? buyVariants[0];
  const images = sortImages(p.images).map((i) => publicImageUrl(i.storage_path));

  const specs = (p.specs ?? {}) as Specs;
  const specRows = SPECS.filter((s) => specs[s.key] !== undefined && specs[s.key] !== "").map((s) => ({
    key: s.key,
    label: s.name,
    value: formatSpec(specs[s.key], s.unit),
  }));
  const highlights = specRows.filter((s) => ["potencia_w", "autonomia_km", "velocidade_kmh"].includes(s.key));

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <div className="mt-6 text-[13px] text-muted">
        <Link href="/" className="hover:text-ink">Início</Link>
        {p.category && (
          <>
            {" › "}
            <Link href={`/catalogo?categoria=${p.category.slug}`} className="hover:text-ink">{p.category.name}</Link>
          </>
        )}
        {p.brand && <> › {p.brand}</>}
      </div>

      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-6">
          <div className="rounded-2xl border border-line bg-white p-5">
            <Gallery images={images} name={p.name} />
          </div>

          {(p.description || specRows.length > 0) && (
            <div className="rounded-2xl border border-line bg-white p-6">
              {p.description && (
                <>
                  <h2 className="font-display text-lg font-bold">Sobre o produto</h2>
                  <p className="mt-3 whitespace-pre-line text-[14.5px] leading-relaxed text-ink-2">{p.description}</p>
                </>
              )}
              {specRows.length > 0 && (
                <>
                  <h2 className={`font-display text-lg font-bold ${p.description ? "mt-7" : ""}`}>Especificações</h2>
                  <table className="mt-3 w-full text-sm">
                    <tbody>
                      {specRows.map((s) => (
                        <tr key={s.key} className="border-b border-line-2 last:border-0">
                          <td className="w-2/5 py-2.5 text-muted">{s.label}</td>
                          <td className="py-2.5 font-medium">{s.value}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="w-2/5 py-2.5 text-muted">Garantia</td>
                        <td className="py-2.5 font-medium">12 meses na loja</td>
                      </tr>
                    </tbody>
                  </table>
                </>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-[140px]">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
            {p.brand && <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">{p.brand}</span>}
            {p.category && <span>{p.category.name}</span>}
            {p.free_shipping && (
              <span className="rounded-full bg-green/10 px-2.5 py-0.5 text-xs font-semibold text-green">🚚 Frete grátis</span>
            )}
          </div>
          <h1 className="font-display mt-3 text-[26px] font-extrabold leading-tight tracking-tight">{p.name}</h1>

          {highlights.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-6">
              {highlights.map((h) => (
                <div key={h.key} className="text-[12.5px] text-muted">
                  <b className="font-display block text-xl tracking-tight text-ink">{h.value}</b>
                  {h.label.toLowerCase()}
                </div>
              ))}
            </div>
          )}

          <hr className="my-5 border-line" />
          <ProductBuy
            variants={buyVariants}
            defaultId={def.id}
            rules={rules}
            productName={p.name}
            productUrl={`${siteUrl()}/produto/${p.slug}`}
            userEmail={user?.email ?? null}
          />

          <hr className="my-5 border-line" />
          <CepCheck freeShipping={p.free_shipping} extraCents={p.shipping_extra_cents} priceCents={def.price} />

          <hr className="my-5 border-line" />
          <div className="space-y-1.5 text-[13px] text-muted">
            <p>🏬 Retirada grátis na loja</p>
            <p>🔒 Pagamento seguro via Mercado Pago</p>
            <p>🛠️ Assistência técnica própria · garantia de 12 meses</p>
          </div>
        </div>
      </div>
    </div>
  );
}
