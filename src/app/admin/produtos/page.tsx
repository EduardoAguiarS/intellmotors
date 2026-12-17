import { getAdminAreaCookie } from "@/lib/admin-area-server";
import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";
import { getOwner } from "@/lib/settings";
import {
  cheapestVariant, discountPct, effectivePrice, isFeatured, publicImageUrl, sortImages, type VariantRow,
} from "@/lib/products";
import { Card, Chip, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { OptimizePhotos } from "@/components/admin/optimize-photos";
import { getStoreScope, stockForScope, storeFilterIds } from "@/lib/admin-store";
import { pendingLabel, pendingOf, type PendingReason } from "@/lib/pending";
import { pendingContext } from "@/lib/pending-server";

export const metadata = { title: "Produtos" };

type Row = {
  id: string;
  code: number;
  name: string;
  brand: string | null;
  active: boolean | null;
  binho_pick: boolean | null;
  quote_only: boolean | null;
  category: { name: string } | null;
  variants: VariantRow[];
  images: { storage_path: string; sort_order: number | null; variant_id: string | null }[];
  featured: unknown;
};

type Props = { searchParams: Promise<{ q?: string; cat?: string; status?: string; vitrine?: string; tipo?: string; ok?: string; erro?: string }> };

/** Filtro "Vitrine": onde o produto aparece em destaque na loja. */
const VITRINE = [
  { id: "", label: "Toda a vitrine" },
  { id: "destaque", label: "Só destaques" },
  { id: "binho", label: "Só Escolha do {dono}" },
  { id: "ambos", label: "Destaque + Escolha do {dono}" },
  { id: "nenhum", label: "Sem destaque nem selo" },
] as const;

/** id que nunca existe: filtro "só destaques" quando ainda não há nenhum destaque */
const NONE = "00000000-0000-0000-0000-000000000000";

/** Etiqueta dourada do selo, nas mesmas cores do selo na loja (fica dourada também no painel azul). */
function BinhoChip({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[#F2C25A]/60 bg-[#FFF8E6] px-2.5 py-0.5 text-xs font-semibold text-[#8C5508]">
      <span aria-hidden>⭐</span> Escolha do {name}
    </span>
  );
}

export default async function ProdutosPage({ searchParams }: Props) {
  const staff = await requirePermission("products", "read");
  const canWrite = can(staff, "products", "write");
  const { q = "", cat = "", status = "ativos", vitrine = "", tipo = "", ok, erro } = await searchParams;
  const supabase = await createClient();
  // painel por área (ROADMAP A4): em Solar, só os kits (categorias solares); em Mobilidade, o resto
  const area = await getAdminAreaCookie();
  const inArea = (c: { area?: string | null }) => !area || area === "geral" || (area === "solar" ? c.area === "solar" : c.area !== "solar");
  const { data: areaCats } = await supabase.from("categories").select("id, area, site_visible");
  const solarIds = (areaCats ?? []).filter((c) => c.area === "solar").map((c) => c.id);
  // Solar: Kits = categorias solares do site; Peças e materiais (?tipo=pecas) = categorias fora do site (ROADMAP B2)
  const kitIds = (areaCats ?? []).filter((c) => c.area === "solar" && c.site_visible !== false).map((c) => c.id);
  const pecaIds = (areaCats ?? []).filter((c) => c.site_visible === false).map((c) => c.id);

  // destaques da home ficam em outra tabela: pega a lista antes para poder filtrar por ela
  const { data: featRows } = await supabase.from("featured_products").select("product_id");
  const featIds = (featRows ?? []).map((f) => f.product_id);

  let query = supabase
    .from("products")
    .select(
      "id, code, name, brand, active, binho_pick, quote_only, category:categories(name), variants:product_variants(id, name, sku, price_cents, promo_price_cents, stock, reserved, min_stock, active), images:product_images(storage_path, sort_order, variant_id), featured:featured_products(product_id)"
    )
    .order("created_at", { ascending: false });
  // busca por nome ou pelo código do produto ("1042", "#1042" ou "cód 1042")
  const term = q.trim();
  const codeTerm = term.replace(/^(c[oó]d(igo)?\.?|#)\s*/i, "");
  if (/^\d{1,7}$/.test(codeTerm)) query = query.or(`code.eq.${codeTerm},name.ilike.%${codeTerm}%`);
  else if (term) query = query.ilike("name", `%${term}%`);
  if (cat) query = query.eq("category_id", cat);
  if (status === "ativos") query = query.eq("active", true);
  if (status === "inativos") query = query.eq("active", false);
  if (vitrine === "binho" || vitrine === "ambos") query = query.eq("binho_pick", true);
  if (vitrine === "destaque" || vitrine === "ambos") query = query.in("id", featIds.length ? featIds : [NONE]);
  if (vitrine === "nenhum") {
    query = query.eq("binho_pick", false);
    if (featIds.length) query = query.not("id", "in", `(${featIds.join(",")})`);
  }

  if (area === "solar") {
    const ids = tipo === "pecas" ? pecaIds : kitIds;
    query = query.in("category_id", ids.length ? ids : [NONE]);
  }
  if (area === "mobilidade" && solarIds.length) query = query.or("category_id.is.null,category_id.not.in.(" + solarIds.join(",") + ")");
  const scope = await getStoreScope(staff.user_id);
  const [{ data, error }, { data: categories }, owner, { count: binhoCount }, scoped] = await Promise.all([
    query,
    supabase.from("categories").select("id, name, area").order("sort_order"),
    getOwner(),
    // quantos produtos ativos têm o selo (vitrine "O Binho recomenda" da home)
    supabase.from("products").select("*", { count: "exact", head: true }).eq("binho_pick", true).eq("active", true),
    // multiloja: "Disponível" segue a loja escolhida no seletor (em "Todas as lojas", o total da rede)
    stockForScope(scope),
  ]);
  const products = ((data ?? []) as unknown as Row[]).map((p) =>
    scoped
      ? {
          ...p,
          variants: p.variants.map((v) => {
            const s = scoped.get(v.id);
            return { ...v, stock: s?.stock ?? 0, reserved: s?.reserved ?? 0 };
          }),
        }
      : p
  );
  // pendências do cadastro (17/12/2026): preço a definir, sem foto, estoque nunca lançado, sem custo
  const canSeeCost = can(staff, "costs", "read");
  const ctx = await pendingContext(
    products.flatMap((p) => p.variants.map((v) => v.id)),
    storeFilterIds(scope),
    canSeeCost
  );
  const pendingMap = new Map<string, PendingReason[]>(
    products.map((p) => [
      p.id,
      pendingOf({
        quoteOnly: !!p.quote_only,
        hasPhoto: p.images.length > 0,
        variants: p.variants,
        neverStocked: ctx.neverStocked,
        costMissing: ctx.costMissing,
      }),
    ])
  );
  const shown = status === "pendentes" ? products.filter((p) => (pendingMap.get(p.id) ?? []).length > 0) : products;
  const filtering = !!(q || cat || vitrine || status !== "ativos");
  // lista vazia conforme o que se está vendo: Produtos (mobilidade), Kits ou Peças e materiais (ROADMAP B2)
  const noun =
    area === "solar" && tipo === "pecas"
      ? { icon: "🔩", none: "Nenhuma peça cadastrada ainda.", filtered: "Nenhuma peça com esses filtros.", first: "Cadastrar a primeira peça" }
      : area === "solar"
        ? { icon: "☀️", none: "Nenhum kit cadastrado ainda.", filtered: "Nenhum kit com esses filtros.", first: "Cadastrar o primeiro kit" }
        : { icon: "🛴", none: "Nenhum produto cadastrado ainda.", filtered: "Nenhum produto com esses filtros.", first: "Cadastrar o primeiro produto" };

  return (
    <>
      <PageHeader
        title={area === "solar" ? (tipo === "pecas" ? "Peças e materiais" : "Kits") : "Produtos"}
        desc={
          <>
            Cadastre com foto, preço e estoque por variação. Ainda sem preço ou estoque? Cadastre assim mesmo: o produto fica
            fora do site e aparece em “Pendentes”.{" "}
            <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              <Link href="/admin/produtos?vitrine=binho" className="whitespace-nowrap font-medium text-[#8C5508] hover:underline">
                ⭐ {binhoCount ?? 0} com o selo Escolha do {owner.name}
              </Link>
              <Link href="/admin/produtos?vitrine=destaque" className="whitespace-nowrap font-medium text-ink hover:underline">
                ◆ {featIds.length} em destaque na home
              </Link>
            </span>
          </>
        }
        actions={
          canWrite && (
            <div className="flex flex-wrap items-start gap-2">
              <OptimizePhotos />
              <Link href="/admin/produtos/revisar" className={btn("default", "sm")}>Revisar preços e estoque</Link>
              <Link href="/admin/produtos/novo" className={btn("primary", "sm")}>{tipo === "pecas" ? "+ Nova peça" : "+ Novo produto"}</Link>
            </div>
          )
        }
      />
      <Flash ok={ok} erro={erro ?? error?.message} />

      <Card>
        {/* no celular: busca e categoria na linha toda (nomes longos); os outros filtros dois a dois */}
        <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
          {tipo && <input type="hidden" name="tipo" value={tipo} />}
          <input name="q" defaultValue={q} placeholder="Buscar por nome ou código…" className={`${inputCls} sm:max-w-[260px]`} />
          <select name="cat" defaultValue={cat} className={`${inputCls} w-full sm:w-auto`}>
            <option value="">Todas as categorias</option>
            {categories?.filter(inArea).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="status" defaultValue={status} className={`${inputCls} min-w-[120px] flex-1 sm:w-auto sm:flex-none`}>
            <option value="ativos">Ativos</option>
            <option value="inativos">Inativos</option>
            <option value="pendentes">Pendentes</option>
            <option value="todos">Todos</option>
          </select>
          <select name="vitrine" defaultValue={vitrine} className={`${inputCls} min-w-[180px] flex-1 sm:w-auto sm:flex-none`}>
            {VITRINE.map((v) => (
              <option key={v.id} value={v.id}>{v.label.replace("{dono}", owner.name)}</option>
            ))}
          </select>
          <button className={btn("dark", "sm")}>Filtrar</button>
          {filtering && <Link href="/admin/produtos" className={btn("ghost", "sm")}>Limpar</Link>}
        </form>

        {shown.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="text-4xl">{noun.icon}</div>
            <p className="mt-3 font-semibold">{filtering ? noun.filtered : noun.none}</p>
            {!filtering && tipo === "pecas" && (
              <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                Placas, inversores, cabos e estruturas que montam os kits. Ficam fora do site: cadastre na categoria Peças solares.
              </p>
            )}
            {!filtering && canWrite && (
              <Link href="/admin/produtos/novo" className={`${btn("primary")} mt-4`}>{noun.first}</Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="rtable w-full text-sm">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3 font-semibold">Produto</th>
                  <th className="px-4 py-3 font-semibold">Categoria</th>
                  <th className="px-4 py-3 font-semibold">Preço</th>
                  <th className="px-4 py-3 font-semibold">
                    Disponível
                    {scope.multi && (
                      <span className="block font-normal normal-case tracking-normal">
                        🏬 {scope.current?.name ?? "total da rede"}
                      </span>
                    )}
                  </th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const pending = pendingMap.get(p.id) ?? [];
                  const cover = sortImages(p.images.filter((im) => !im.variant_id))[0] ?? sortImages(p.images)[0];
                  const cheap = cheapestVariant(p.variants);
                  const multiPrice = new Set(p.variants.filter((v) => v.active !== false).map(effectivePrice)).size > 1;
                  return (
                    <tr key={p.id} className={`border-t border-line-2 align-middle ${p.active ? "" : "text-muted"}`}>
                      <td data-main className="px-4 py-3">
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
                              {[`Cód. ${p.code}`, p.brand, `${p.variants.length} variaç${p.variants.length === 1 ? "ão" : "ões"}`].filter(Boolean).join(" · ")}
                              {!cover && " · sem foto"}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td data-label="Categoria" className="px-4 py-3">{p.category?.name ?? "—"}</td>
                      <td data-label="Preço" className="px-4 py-3 whitespace-nowrap">
                        {cheap && effectivePrice(cheap) === 0 ? (
                          <Chip tone={p.quote_only ? "neutral" : "warn"}>{p.quote_only ? "Sob consulta" : "Preço a definir"}</Chip>
                        ) : cheap ? (
                          <>
                            {multiPrice && <span className="text-xs text-muted">a partir de </span>}
                            <b>{brl(effectivePrice(cheap))}</b>
                            {cheap.promo_price_cents && (
                              <span className="ml-1.5"><Chip tone="brand">{discountPct(cheap)}% OFF</Chip></span>
                            )}
                          </>
                        ) : "—"}
                      </td>
                      <td data-label="Disponível" className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {p.variants.map((v) => {
                            const avail = v.stock - v.reserved;
                            const tone = v.active === false ? "neutral" : avail <= 0 ? "bad" : avail <= (v.min_stock ?? 0) ? "warn" : "ok";
                            const label = p.variants.length === 1 && v.name === "Padrão" ? `${avail}` : `${v.name} ${avail}`;
                            return <Chip key={v.id} tone={tone}>{label}</Chip>;
                          })}
                        </div>
                      </td>
                      <td data-label="Status" className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Chip tone={p.active ? "ok" : "neutral"}>{p.active ? "Ativo" : "Inativo"}</Chip>
                          {isFeatured(p.featured) && <Chip tone="dark">Destaque</Chip>}
                          {p.binho_pick && <BinhoChip name={owner.name} />}
                          {pending.length > 0 && <Chip tone="warn">{pendingLabel(pending)}</Chip>}
                        </div>
                      </td>
                      <td data-actions className="px-4 py-3 text-right">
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
        <span>💡</span>
        <span>
          Verde: em estoque · amarelo: no mínimo ou abaixo · vermelho: esgotado. “Disponível” já desconta as reservas de pedidos aguardando pagamento.
          {scope.multi && ` Números de: ${scope.current?.name ?? "todas as lojas somadas"} (troque no seletor de loja).`}
        </span>
      </p>
    </>
  );
}
