import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { centsToInput } from "@/lib/format";
import {
  MAX_IMAGES, isFeatured, publicImageUrl, sortImages, type ImageRow, type VariantRow,
} from "@/lib/products";
import { Card, Chip, Field, Flash, Hint, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { PaymentFields, ProductInfoFields, ShippingFields, VariantFields, VisibilityFields } from "@/components/admin/product-fields";
import { getSettings } from "@/lib/settings";
import { PRODUCT_PAYMENT_COLUMNS, type ProductPaymentOverrides } from "@/lib/payment";
import { PhotoUploader } from "@/components/admin/photo-uploader";
import { SubmitButton } from "@/components/admin/submit-button";
import { addVariant, deleteImage, makeCover, updateProduct, updateVariant } from "../actions";

type Product = ProductPaymentOverrides & {
  free_shipping: boolean;
  shipping_extra_cents: number;
  id: string;
  name: string;
  slug: string;
  brand: string | null;
  description: string | null;
  specs: unknown;
  active: boolean | null;
  category_id: string | null;
  variants: VariantRow[];
  images: ImageRow[];
  featured: unknown;
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; erro?: string }>;
};

export default async function EditarProdutoPage({ params, searchParams }: Props) {
  const staff = await requirePermission("products", "read");
  const canWrite = can(staff, "products", "write");
  const { id } = await params;
  const { ok, erro } = await searchParams;
  const supabase = await createClient();

  const [{ data }, { data: categories }, settings] = await Promise.all([
    supabase
      .from("products")
      .select(
        `id, name, slug, brand, description, specs, active, category_id, free_shipping, shipping_extra_cents, ${PRODUCT_PAYMENT_COLUMNS}, variants:product_variants(id, name, sku, price_cents, promo_price_cents, stock, reserved, min_stock, active), images:product_images(id, storage_path, sort_order, alt), featured:featured_products(product_id)`
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("categories").select("id, name").order("sort_order"),
    getSettings(),
  ]);
  if (!data) notFound();
  const product = data as unknown as Product;
  const images = sortImages(product.images);
  const variants = [...product.variants].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <>
      <PageHeader
        title={product.name}
        desc={<>/produto/{product.slug}</>}
        actions={
          <>
            <Chip tone={product.active ? "ok" : "neutral"}>{product.active ? "Ativo" : "Inativo"}</Chip>
            {isFeatured(product.featured) && <Chip tone="dark">Destaque</Chip>}
            {product.active && (
              <Link href={`/produto/${product.slug}`} target="_blank" className={btn("default", "sm")}>Ver na loja ↗</Link>
            )}
            <Link href="/admin/produtos" className={btn("default", "sm")}>← Produtos</Link>
          </>
        }
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
        {/* Dados do produto */}
        <Card className="p-6">
          <form action={updateProduct.bind(null, product.id)}>
            <fieldset disabled={!canWrite}>
              <ProductInfoFields product={product} categories={categories ?? []} />
              <PaymentFields product={product} settings={settings} />
              <ShippingFields freeShipping={product.free_shipping} extraCents={product.shipping_extra_cents} />
              <Section title="Visibilidade">
                <div className="mt-4">
                  <VisibilityFields active={product.active ?? true} featured={isFeatured(product.featured)} />
                </div>
              </Section>
              {canWrite && (
                <div className="mt-6 flex gap-2">
                  <SubmitButton className={btn("primary")}>Salvar produto</SubmitButton>
                </div>
              )}
            </fieldset>
          </form>
        </Card>

        {/* Fotos */}
        <Card className="p-6 xl:sticky xl:top-6">
          <Section first title={`Fotos (${images.length}/${MAX_IMAGES})`} desc="A primeira é a capa na loja.">
            {images.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {images.map((img, i) => (
                  <div key={img.id} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-bg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={publicImageUrl(img.storage_path)} alt={img.alt ?? ""} className="h-full w-full object-cover" />
                    {i === 0 && (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-ink px-2 py-0.5 text-[11px] font-semibold text-white">Capa</span>
                    )}
                    {canWrite && (
                      <div className="absolute inset-x-1.5 bottom-1.5 flex justify-center gap-1 transition xl:opacity-0 xl:group-focus-within:opacity-100 xl:group-hover:opacity-100">
                        {i > 0 && (
                          <form action={makeCover.bind(null, product.id, img.id)}>
                            <SubmitButton pendingText="…" className="rounded-full bg-white/95 px-2 py-1 text-[11px] font-semibold shadow">
                              Capa
                            </SubmitButton>
                          </form>
                        )}
                        <form action={deleteImage.bind(null, product.id, img.id)}>
                          <SubmitButton
                            confirm="Remover esta foto?"
                            pendingText="…"
                            className="rounded-full bg-white/95 px-2 py-1 text-[11px] font-semibold text-red shadow"
                          >
                            Remover
                          </SubmitButton>
                        </form>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {canWrite && <PhotoUploader productId={product.id} remaining={MAX_IMAGES - images.length} />}
            <Hint>Quadradas (1200×1200), fundo branco, até 5 MB cada.</Hint>
          </Section>
        </Card>
      </div>

      {/* Variações */}
      <Card className="mt-5 p-6">
        <Section
          first
          title="Variações e preço"
          desc="Cada variação tem preço e estoque próprios. Para repor estoque use Estoque → Entrada; aqui o saldo é só leitura."
        >
          <div className="mt-2">
            {variants.map((v) => (
              <VariantRowForm key={v.id} productId={product.id} v={v} canWrite={canWrite} />
            ))}
          </div>

          {canWrite && (
            <details className="group mt-4 rounded-2xl border border-line-2 bg-bg/60 p-4 open:bg-white">
              <summary className={`${btn("soft", "sm")} list-none [&::-webkit-details-marker]:hidden`}>+ Nova variação</summary>
              <form action={addVariant.bind(null, product.id)} className="mt-2">
                <VariantFields defaultName="" />
                <SubmitButton className={`${btn("primary", "sm")} mt-5`} pendingText="Adicionando…">Adicionar variação</SubmitButton>
              </form>
            </details>
          )}
        </Section>
      </Card>
    </>
  );
}

function VariantRowForm({ productId, v, canWrite }: { productId: string; v: VariantRow; canWrite: boolean }) {
  const avail = v.stock - v.reserved;
  const tone = avail <= 0 ? "bad" : avail <= (v.min_stock ?? 0) ? "warn" : "ok";
  return (
    <form
      action={updateVariant.bind(null, productId, v.id)}
      className={`border-b border-line-2 py-4 last:border-0 ${v.active === false ? "opacity-60" : ""}`}
    >
      <fieldset disabled={!canWrite} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr_80px_170px_auto]">
        <Field compact label="Variação">
          <input name="variant_name" required defaultValue={v.name} className={inputCls} />
        </Field>
        <Field compact label="SKU">
          <input name="sku" defaultValue={v.sku ?? ""} className={`${inputCls} uppercase`} />
        </Field>
        <Field compact label="Preço de tabela">
          <input name="price" required inputMode="decimal" defaultValue={centsToInput(v.price_cents)} className={inputCls} />
        </Field>
        <Field compact label="Promocional">
          <input name="promo_price" inputMode="decimal" defaultValue={centsToInput(v.promo_price_cents)} placeholder="—" className={inputCls} />
        </Field>
        <Field compact label="Mín.">
          <input name="min_stock" inputMode="numeric" defaultValue={v.min_stock ?? 1} className={inputCls} />
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Estoque</span>
          <div className="flex h-[42px] flex-col justify-center">
            <Chip tone={tone}>{avail <= 0 ? "Esgotado" : `${avail} disponíve${avail === 1 ? "l" : "is"}`}</Chip>
            <span className="mt-0.5 text-[11px] text-muted">{v.stock} físico · {v.reserved} reservado</span>
          </div>
        </div>
        <div className="flex items-center gap-3 pb-1.5">
          <Toggle name="variant_active" defaultChecked={v.active !== false} label="Ativa" />
          {canWrite && <SubmitButton className={btn("default", "sm")}>Salvar</SubmitButton>}
        </div>
      </fieldset>
    </form>
  );
}
