import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { brl, centsToInput } from "@/lib/format";
import {
  MAX_IMAGES, isFeatured, publicImageUrl, sortImages, type ImageRow, type VariantRow,
} from "@/lib/products";
import { Card, Chip, Field, Flash, Hint, PageHeader, Section, Toggle, btn, inputCls } from "@/components/admin/ui";
import { PaymentFields, ProductInfoFields, ShippingFields, VariantFields, VisibilityFields } from "@/components/admin/product-fields";
import { getSettings } from "@/lib/settings";
import { PRODUCT_PAYMENT_COLUMNS, type ProductPaymentOverrides } from "@/lib/payment";
import { PhotoUploader } from "@/components/admin/photo-uploader";
import { SubmitButton } from "@/components/admin/submit-button";
import { MoneyInput } from "@/components/admin/money-input";
import { AutoSubmitForm } from "@/components/store/auto-submit-form";
import { BinhoFields } from "@/components/admin/binho-fields";
import { getAdminAreaCookie } from "@/lib/admin-area-server";
import { ProductVideoInput } from "@/components/admin/product-video-input";
import { addVariant, deleteImage, makeCover, setImageVariant, updateProduct, updateVariant } from "../actions";
import { getStoreScope, stockForScope, storeFilterIds, type ScopedStock } from "@/lib/admin-store";
import { Authorship, ChangeHistory } from "@/components/admin/authorship";
import { KitComposition, type KitItemRow, type PartOption } from "@/components/admin/kit-composition";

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
  active: boolean | null;
  binho_pick: boolean | null;
  binho_note: string | null;
  video_path: string | null;
  category_id: string | null;
  variants: VariantRow[];
  images: (ImageRow & { variant_id: string | null })[];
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
        `id, code, name, slug, brand, description, specs, active, binho_pick, binho_note, warranty, quote_only, video_path, category_id, free_shipping, shipping_extra_cents, ${PRODUCT_PAYMENT_COLUMNS}, variants:product_variants(id, name, sku, price_cents, promo_price_cents, stock, reserved, min_stock, active), images:product_images(id, storage_path, sort_order, alt, variant_id), featured:featured_products(product_id)`
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("categories").select("id, name, area, site_visible").order("sort_order"),
    getSettings(),
  ]);
  if (!data) notFound();
  const product = data as unknown as Product;
  // categorias da área do painel (a do produto sempre aparece, mesmo sendo de outra área)
  const area = await getAdminAreaCookie();
  const formCats = (categories ?? []).filter((c) => c.id === product.category_id || !area || area === "geral" || c.area === area);
  // kit solar (categoria solar que aparece no site): composição com as peças (categorias fora do site), ROADMAP B2
  const cat = (categories ?? []).find((c) => c.id === product.category_id);
  const isKit = cat?.area === "solar" && cat.site_visible !== false;
  let kitItems: KitItemRow[] = [];
  let parts: PartOption[] = [];
  if (isKit) {
    const partCats = (categories ?? []).filter((c) => c.site_visible === false).map((c) => c.id);
    const [k, pr] = await Promise.all([
      supabase.from("kit_items").select("part_id, quantity, unit, part:products!kit_items_part_id_fkey(id, name, code, specs)").eq("kit_id", product.id).order("sort_order"),
      supabase.from("products").select("id, name, code, specs").in("category_id", partCats.length ? partCats : ["00000000-0000-0000-0000-000000000000"]).order("name"),
    ]);
    kitItems = (k.data ?? []) as unknown as KitItemRow[];
    parts = (pr.data ?? []) as unknown as PartOption[];
  }
  const images = sortImages(product.images);
  // multiloja: o saldo mostrado segue a loja escolhida no seletor (em "Todas as lojas", a soma, com cada loja embaixo)
  const scope = await getStoreScope(staff.user_id);
  const scoped = await stockForScope(scope, product.variants.map((v) => v.id));
  const stockLabel = scope.multi ? scope.current?.name ?? "todas as lojas" : null;
  const variants = [...product.variants]
    .map((v) => {
      const s = scoped?.get(v.id);
      return scoped ? { ...v, stock: s?.stock ?? 0, reserved: s?.reserved ?? 0 } : v;
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const variantName = new Map(variants.map((v) => [v.id, v.name]));

  // estoque e custo do kit (0064): quantos kits dá para montar na loja do seletor, custo das peças e margem
  const canCost = can(staff, "costs", "read");
  let kitStock: { rows: { name: string; need: number; avail: number; cost: number | null }[]; possible: number; cost: number | null } | null = null;
  if (isKit && kitItems.length) {
    const sbs = createServiceClient();
    const partIds = kitItems.map((k) => k.part_id);
    const { data: pv } = await sbs.from("product_variants").select("id, product_id, active, stock, reserved").in("product_id", partIds).order("id");
    const firstVar = new Map<string, { id: string; stock: number; reserved: number }>();
    for (const v of [...(pv ?? [])].sort((a, b) => Number(b.active ?? false) - Number(a.active ?? false)))
      if (!firstVar.has(v.product_id)) firstVar.set(v.product_id, { id: v.id, stock: v.stock, reserved: v.reserved });
    const vids = [...firstVar.values()].map((v) => v.id);
    const st = await stockForScope(scope, vids);
    const costOf = new Map<string, number[]>();
    if (canCost && vids.length) {
      const ids = storeFilterIds(scope);
      let cq = sbs.from("store_stock_cost").select("variant_id, avg_cost_cents").in("variant_id", vids);
      if (ids) cq = cq.in("store_id", ids);
      const { data: costs } = await cq;
      for (const c of costs ?? []) costOf.set(c.variant_id, [...(costOf.get(c.variant_id) ?? []), c.avg_cost_cents]);
    }
    const rows = kitItems.map((k) => {
      const v = firstVar.get(k.part_id);
      const s = v ? st?.get(v.id) : undefined;
      const cs = v ? costOf.get(v.id) : undefined;
      const avail = v ? (st ? (s?.stock ?? 0) - (s?.reserved ?? 0) : v.stock - v.reserved) : 0;
      return { name: k.part?.name ?? "Peça", need: Math.ceil(Number(k.quantity)), avail, cost: cs?.length ? Math.round(cs.reduce((a, b) => a + b, 0) / cs.length) : null };
    });
    const possible = Math.min(...rows.map((r) => (r.need > 0 ? Math.floor(Math.max(r.avail, 0) / r.need) : Infinity)));
    kitStock = {
      rows,
      possible: Number.isFinite(possible) ? possible : 0,
      cost: rows.every((r) => r.cost != null) ? rows.reduce((n, r) => n + (r.cost ?? 0) * r.need, 0) : null,
    };
  }
  const kitPrice = variants.length ? Math.min(...variants.map((v) => v.promo_price_cents ?? v.price_cents)) : 0;
  // capa do produto = 1ª foto geral; capa de cada variação = 1ª foto dela (a ordem já vem de sort_order)
  const productCoverId = (images.find((im) => !im.variant_id) ?? images[0])?.id;
  const variantCoverIds = new Set(
    variants.map((v) => images.find((im) => im.variant_id === v.id)?.id).filter((x): x is string => !!x)
  );
  const coverLabel = (im: (typeof images)[number]) =>
    im.id === productCoverId && !im.variant_id
      ? "Capa"
      : variantCoverIds.has(im.id)
        ? `Capa · ${variantName.get(im.variant_id!) ?? "variação"}`
        : im.id === productCoverId
          ? "Capa"
          : null;
  // variação "padrão" para pré-preencher a próxima: a chamada Padrão, ou a primeira ativa
  const baseV = variants.find((v) => v.name === "Padrão") ?? variants.find((v) => v.active !== false) ?? variants[0];
  const base = baseV
    ? {
        priceCents: baseV.price_cents,
        promoCents: baseV.promo_price_cents,
        minStock: baseV.min_stock,
        skuPrefix: baseV.sku?.includes("-") ? baseV.sku.split("-").slice(0, -1).join("-") : baseV.sku ?? undefined,
      }
    : undefined;

  return (
    <>
      <PageHeader
        title={product.name}
        desc={
          <>
            <b className="text-ink">Cód. {product.code}</b> · /produto/{product.slug}
          </>
        }
        actions={
          <>
            <Chip tone={product.active ? "ok" : "neutral"}>{product.active ? "Ativo" : "Inativo"}</Chip>
            {product.variants.some((v) => v.active !== false && v.price_cents === 0) && <Chip tone="warn">Preço a definir</Chip>}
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
              <ProductInfoFields product={product} categories={formCats} />
              <PaymentFields product={product} settings={settings} />
              <ShippingFields freeShipping={product.free_shipping} extraCents={product.shipping_extra_cents} />
              <BinhoFields pick={!!product.binho_pick} note={product.binho_note} />
              <Section title="Visibilidade">
                <div className="mt-4">
                  <VisibilityFields active={product.active ?? true} featured={isFeatured(product.featured)} quoteOnly={!!(product as { quote_only?: boolean | null }).quote_only} />
                </div>
              </Section>
              {canWrite && (
                <div className="mt-6 flex gap-2">
                  <SubmitButton className={btn("primary")}>Salvar produto</SubmitButton>
                </div>
              )}
            </fieldset>
          </form>
          {/* autoria: quem criou, última alteração e o histórico de preço e cadastro (produto + variações) */}
          <div className="mt-6 space-y-3 border-t border-line-2 pt-4">
            <Authorship table="products" id={product.id} />
            <ChangeHistory
              sources={[
                { table: "products", keys: [product.id] },
                { table: "product_variants", keys: variants.map((v) => v.id) },
              ]}
              labels={Object.fromEntries(variants.map((v) => [v.id, v.name === "Padrão" ? "Preço e variação" : `Variação ${v.name}`]))}
              title="Histórico de preço e cadastro"
            />
          </div>
        </Card>

        {/* Fotos */}
        <Card className="p-6 xl:sticky xl:top-6">
          <Section first title={`Fotos (${images.length}/${MAX_IMAGES})`} desc={variants.length > 1 ? "Capa do produto: 1ª foto de “Todas” (catálogo e home). Capa da cor: 1ª foto daquela variação." : "A primeira é a capa na loja."}>
            {/* 2 colunas no celular: com 3, a etiqueta e os botões da foto não cabem */}
            {images.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {images.map((img) => (
                  <div key={img.id}>
                  <div className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-bg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={publicImageUrl(img.storage_path)} alt={img.alt ?? ""} className="h-full w-full object-cover" />
                    {coverLabel(img) && (
                      <span
                        className={`absolute left-1.5 top-1.5 max-w-[calc(100%-12px)] truncate rounded-full px-2 py-0.5 text-[11px] font-semibold text-white ${
                          img.variant_id ? "bg-brand" : "bg-ink"
                        }`}
                      >
                        {coverLabel(img)}
                      </span>
                    )}
                    {canWrite && (
                      <div className="absolute inset-x-1.5 bottom-1.5 flex justify-center gap-1 transition xl:opacity-0 xl:group-focus-within:opacity-100 xl:group-hover:opacity-100">
                        {!coverLabel(img) && (
                          <form action={makeCover.bind(null, product.id, img.id)}>
                            <SubmitButton pendingText="…" className="rounded-full bg-white/95 px-2.5 py-1.5 text-xs font-semibold shadow sm:px-2 sm:py-1 sm:text-[11px]">
                              {img.variant_id ? "Capa da cor" : "Capa"}
                            </SubmitButton>
                          </form>
                        )}
                        <form action={deleteImage.bind(null, product.id, img.id)}>
                          <SubmitButton
                            confirm="Remover esta foto?"
                            pendingText="…"
                            className="rounded-full bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-red shadow sm:px-2 sm:py-1 sm:text-[11px]"
                          >
                            Remover
                          </SubmitButton>
                        </form>
                      </div>
                    )}
                  </div>
                  {variants.length > 1 &&
                    (canWrite ? (
                      <AutoSubmitForm action={setImageVariant.bind(null, product.id, img.id)} className="mt-1">
                        <select
                          name="variant_id"
                          defaultValue={img.variant_id ?? ""}
                          aria-label="Variação da foto"
                          className="w-full rounded-lg border border-line bg-white px-1.5 py-1.5 text-xs outline-none focus:border-brand sm:py-1 sm:text-[11px]"
                        >
                          <option value="">Todas</option>
                          {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                        </select>
                      </AutoSubmitForm>
                    ) : (
                      <span className="mt-1 block text-center text-[11px] text-muted">{img.variant_id ? variantName.get(img.variant_id) : "Todas"}</span>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {canWrite && (
              <PhotoUploader
                productId={product.id}
                remaining={MAX_IMAGES - images.length}
                variants={variants.map((v) => ({ id: v.id, name: v.name }))}
              />
            )}
            <Hint>
              Quadradas, fundo branco. Pode enviar direto do celular: a foto é otimizada ao enviar.
              {variants.length > 1 && " Fotos ligadas a uma variação só aparecem quando o cliente escolhe ela; “Todas” aparecem sempre."}
            </Hint>
          </Section>
          <Section title="Vídeo" desc="Aparece na galeria, logo depois da capa, com o botão “Ver vídeo”. Ideal: vertical, até 60 s.">
            {canWrite ? (
              <ProductVideoInput productId={product.id} current={product.video_path} />
            ) : (
              <p className="mt-2 text-sm text-muted">{product.video_path ? "Produto com vídeo." : "Sem vídeo."}</p>
            )}
          </Section>
        </Card>
      </div>

      {isKit && <KitComposition kitId={product.id} items={kitItems} parts={parts} canWrite={canWrite} />}
      {kitStock && (
        <Card className="mt-5 p-6">
          <Section first title="Estoque e custo do kit" desc={`Peças disponíveis em ${stockLabel ?? "estoque"} (sem o que já está reservado para outros pedidos).`}>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-bg p-4">
                <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Dá para montar</span>
                <b className={`mt-1 block text-xl ${kitStock.possible === 0 ? "text-red" : ""}`}>{kitStock.possible} kit(s)</b>
              </div>
              {canCost && (
                <>
                  <div className="rounded-xl bg-bg p-4">
                    <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Custo das peças</span>
                    <b className="mt-1 block text-xl">{kitStock.cost != null ? brl(kitStock.cost) : "—"}</b>
                    {kitStock.cost == null && <span className="block text-xs text-muted">Alguma peça sem custo no Estoque</span>}
                  </div>
                  <div className="rounded-xl bg-bg p-4">
                    <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Margem do kit</span>
                    {kitStock.cost != null && kitPrice > 0 ? (
                      <b className={`mt-1 block text-xl ${(kitPrice - kitStock.cost) / kitPrice < 0.1 ? "text-red" : (kitPrice - kitStock.cost) / kitPrice < 0.25 ? "text-amber" : "text-green"}`}>
                        {Math.round(((kitPrice - kitStock.cost) / kitPrice) * 100)}%
                      </b>
                    ) : (
                      <b className="mt-1 block text-xl">—</b>
                    )}
                    {kitPrice > 0 && <span className="block text-xs text-muted">sobre {brl(kitPrice)}</span>}
                  </div>
                </>
              )}
            </div>
            <table className="rtable mt-4 w-full text-sm">
              <thead>
                <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                  <th className="py-2 pr-3">Peça</th>
                  <th className="py-2 pr-3 text-right">Precisa</th>
                  <th className="py-2 pr-3 text-right">Disponível</th>
                  {canCost && <th className="py-2 pr-3 text-right">Custo médio</th>}
                </tr>
              </thead>
              <tbody>
                {kitStock.rows.map((r) => (
                  <tr key={r.name} className="border-t border-line-2">
                    <td data-main="" className="py-2 pr-3 font-medium">{r.name}</td>
                    <td data-label="Precisa" className="py-2 pr-3 text-right">{r.need}</td>
                    <td data-label="Disponível" className={`py-2 pr-3 text-right font-semibold ${r.avail < r.need ? "text-red" : "text-green"}`}>{r.avail}</td>
                    {canCost && <td data-label="Custo médio" className="py-2 pr-3 text-right">{r.cost != null ? brl(r.cost) : "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </Card>
      )}

      {/* Variações */}
      <Card className="mt-5 p-6">
        <Section
          first
          title="Variações e preço"
          desc={
            stockLabel
              ? `Cada variação tem preço próprio e estoque por loja. Saldo mostrado: 🏬 ${stockLabel} (troque no seletor de loja). Para repor use Estoque → Entrada; aqui o saldo é só leitura.`
              : "Cada variação tem preço e estoque próprios. Para repor estoque use Estoque → Entrada; aqui o saldo é só leitura."
          }
        >
          <div className="mt-2">
            {variants.map((v) => (
              <VariantRowForm key={v.id} productId={product.id} v={v} canWrite={canWrite} byStore={scoped?.get(v.id)?.byStore} />
            ))}
          </div>

          {canWrite && (
            <details className="group mt-4 rounded-2xl border border-line-2 bg-bg/60 p-4 open:bg-white">
              <summary className={`${btn("soft", "sm")} list-none [&::-webkit-details-marker]:hidden`}>+ Nova variação</summary>
              <form action={addVariant.bind(null, product.id)} className="mt-2">
                <VariantFields defaultName="" base={base} />
                <SubmitButton className={`${btn("primary", "sm")} mt-5`} pendingText="Adicionando…">Adicionar variação</SubmitButton>
              </form>
            </details>
          )}
        </Section>
      </Card>
    </>
  );
}

function VariantRowForm({
  productId, v, canWrite, byStore,
}: { productId: string; v: VariantRow; canWrite: boolean; byStore?: ScopedStock["byStore"] }) {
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
        <Field compact label={v.price_cents > 0 ? "Preço de tabela" : "Preço de tabela ⚠️"}>
          <MoneyInput name="price" defaultCents={v.price_cents || null} placeholder="a definir" />
        </Field>
        <Field compact label="Promocional">
          <MoneyInput name="promo_price" defaultCents={v.promo_price_cents} placeholder="—" />
        </Field>
        <Field compact label="Mín.">
          <input name="min_stock" inputMode="numeric" defaultValue={v.min_stock ?? 1} className={inputCls} />
        </Field>
        <div>
          <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Estoque</span>
          <div className="flex min-h-[42px] flex-col justify-center">
            <Chip tone={tone}>{avail <= 0 ? "Esgotado" : `${avail} disponíve${avail === 1 ? "l" : "is"}`}</Chip>
            <span className="mt-0.5 text-[11px] text-muted">{v.stock} físico · {v.reserved} reservado</span>
            {byStore && byStore.length > 0 && (
              <span className="text-[11px] text-ink-2">{byStore.map((s) => `${s.name} ${s.avail}`).join(" · ")}</span>
            )}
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
