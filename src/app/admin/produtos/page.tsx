import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import {
  cheapestVariant, discountPct, effectivePrice, isFeatured, publicImageUrl, sortImages, type VariantRow,
} from "@/lib/products";
import { Card, Chip, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { OptimizePhotos } from "@/components/admin/optimize-photos";

export const metadata = { title: "Produtos" };

type Row = {
  id: string;
  name: string;
  brand: string | null;
  active: boolean | null;
  category: { name: string } | null;
  variants: VariantRow[];
  images: { storage_path: string; sort_order: number | null; variant_id: string | null }[];
  featured: unknown;
};

type Props = { searchParams: Promise<{ q?: string; cat?: string; status?: string; ok?: string; erro?: string }> };

export default async function ProdutosPage({ searchParams }: Props) {
  const staff = await requirePermission("products", "read");
  const canWrite = can(staff, "products", "write");
  const { q = "", cat = "", status = "ativos", ok, erro } = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("products")
    .select(
      "id, name, brand, active, category:categories(name), variants:product_variants(id, name, sku, price_cents, promo_price_cents, stock, reserved, min_stock, active), images:product_images(storage_path, sort_order, variant_id), featured:featured_products(product_id)"
    )
    .order("created_at", { ascending: false });
  if (q) query = query.ilike("name", `%${q}%`);
  if (cat) query = query.eq("category_id", cat);
  if (status === "ativos") query = query.eq("active", true);
  if (status === "inativos") query = query.eq("active", false);

  const [{ data, error }, { data: categories }] = await Promise.all([
    query,
    supabase.from("categories").select("id, name").order("sort_order"),
  ]);
  const products = (data ?? []) as unknown as Row[];
  const filtering = !!(q || cat || status !== "ativos");

  return (
    <>
      <PageHeader
        title="Produtos"
        desc="Cadastre com foto, preço e estoque por variação."
        actions={
          canWrite && (
            <div className="flex flex-wrap items-start gap-2">
              <OptimizePhotos />
              <Link href="/admin/produtos/novo" className={btn("primary", "sm")}>+ Novo produto</Link>
            </div>
          )
        }
      />
      <Flash ok={ok} erro={erro ?? error?.message} />

      <Card>
        <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
          <input name="q" defaultValue={q} placeholder="Buscar produto…" className={`${inputCls} max-w-[260px]`} />
          <select name="cat" defaultValue={cat} className={`${inputCls} w-auto`}>
            <option value="">Todas as categorias</option>
            {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="status" defaultValue={status} className={`${inputCls} w-auto`}>
            <option value="ativos">Ativos</option>
            <option value="inativos">Inativos</option>
            <option value="todos">Todos</option>
          </select>
          <button className={btn("dark", "sm")}>Filtrar</button>
          {filtering && <Link href="/admin/produtos" className={btn("ghost", "sm")}>Limpar</Link>}
        </form>

        {products.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="text-4xl">🛴</div>
            <p className="mt-3 font-semibold">{filtering ? "Nenhum produto com esses filtros." : "Nenhum produto cadastrado ainda."}</p>
            {!filtering && canWrite && (
              <Link href="/admin/produtos/novo" className={`${btn("primary")} mt-4`}>Cadastrar o primeiro produto</Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3 font-semibold">Produto</th>
                  <th className="px-4 py-3 font-semibold">Categoria</th>
                  <th className="px-4 py-3 font-semibold">Preço</th>
                  <th className="px-4 py-3 font-semibold">Disponível</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const cover = sortImages(p.images.filter((im) => !im.variant_id))[0] ?? sortImages(p.images)[0];
                  const cheap = cheapestVariant(p.variants);
                  const multiPrice = new Set(p.variants.filter((v) => v.active !== false).map(effectivePrice)).size > 1;
                  return (
                    <tr key={p.id} className={`border-t border-line-2 align-middle ${p.active ? "" : "text-muted"}`}>
                      <td className="px-4 py-3">
                        <Link href={`/admin/produtos/${p.id}`} className="flex items-center gap-3">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-bg text-xl">
                            {cover ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={publicImageUrl(cover.storage_path)} alt="" className="h-full w-full object-cover" />
                            ) : "📷"}
                          </span>
                          <span>
                            <b className="block text-ink">{p.name}</b>
                            <span className="text-xs text-muted">
                              {[p.brand, `${p.variants.length} variaç${p.variants.length === 1 ? "ão" : "ões"}`].filter(Boolean).join(" · ")}
                              {!cover && " · sem foto"}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-4 py-3">{p.category?.name ?? "—"}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {cheap ? (
                          <>
                            {multiPrice && <span className="text-xs text-muted">a partir de </span>}
                            <b>{brl(effectivePrice(cheap))}</b>
                            {cheap.promo_price_cents && (
                              <span className="ml-1.5"><Chip tone="brand">{discountPct(cheap)}% OFF</Chip></span>
                            )}
                          </>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {p.variants.map((v) => {
                            const avail = v.stock - v.reserved;
                            const tone = v.active === false ? "neutral" : avail <= 0 ? "bad" : avail <= (v.min_stock ?? 0) ? "warn" : "ok";
                            const label = p.variants.length === 1 && v.name === "Padrão" ? `${avail}` : `${v.name} ${avail}`;
                            return <Chip key={v.id} tone={tone}>{label}</Chip>;
                          })}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Chip tone={p.active ? "ok" : "neutral"}>{p.active ? "Ativo" : "Inativo"}</Chip>
                          {isFeatured(p.featured) && <Chip tone="dark">Destaque</Chip>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link href={`/admin/produtos/${p.id}`} className={btn("default", "sm")}>{canWrite ? "Editar" : "Ver"}</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 flex gap-1.5 text-xs text-muted">
        <span>💡</span>Verde: em estoque · amarelo: no mínimo ou abaixo · vermelho: esgotado. “Disponível” já desconta as reservas de pedidos aguardando pagamento.
      </p>
    </>
  );
}
