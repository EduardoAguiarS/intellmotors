import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { CARD_SELECT, getCategories, toCards } from "@/lib/catalog";
import { getSiteArea } from "@/lib/site-area";
import { getSettings } from "@/lib/settings";
import { ProductGrid } from "@/components/store/product-card";
import { AutoSubmitForm } from "@/components/store/auto-submit-form";
import { CollapsibleFilters } from "@/components/store/collapsible-filters";
import { getSiteStockMap } from "@/lib/site-store";

const PAGE_SIZE = 24;

const PRICE_RANGES = [
  { id: "ate-1500", label: "até R$ 1.500", min: 0, max: 150000 },
  { id: "1500-5000", label: "R$ 1.500 a R$ 5.000", min: 150000, max: 500000 },
  { id: "5000-10000", label: "R$ 5.000 a R$ 10.000", min: 500000, max: 1000000 },
  { id: "acima-10000", label: "acima de R$ 10.000", min: 1000000, max: Infinity },
];

const SORTS = [
  { id: "relevancia", label: "Mais relevantes" },
  { id: "menor", label: "Menor preço" },
  { id: "maior", label: "Maior preço" },
  { id: "novos", label: "Lançamentos" },
];

type SP = {
  q?: string;
  categoria?: string;
  marca?: string | string[];
  preco?: string | string[];
  estoque?: string;
  ofertas?: string;
  ordem?: string;
  pagina?: string;
};

const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const { categoria, q } = await searchParams;
  const cat = (await getCategories()).find((c) => c.slug === categoria);
  return { title: q ? `Busca: ${q}` : cat?.name ?? "Catálogo" };
}

export default async function CatalogoPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const marcas = arr(sp.marca);
  const precos = arr(sp.preco);
  const estoque = sp.estoque === "1";
  const ofertas = sp.ofertas === "1";
  const ordem = sp.ordem ?? "relevancia";
  const pagina = Math.max(1, Number(sp.pagina) || 1);

  // stock: saldo da loja que o site está mostrando (multiloja; na principal é o número da variação)
  const [allCats, settings, stock, siteArea] = await Promise.all([getCategories(), getSettings(), getSiteStockMap(), getSiteArea()]);
  // área: a da categoria pedida no link (ex.: um kit solar) ou a escolhida na chave do topo
  const area = allCats.find((c) => c.slug === sp.categoria)?.area ?? siteArea;
  const categories = allCats.filter((c) => c.area === area);
  const cat = categories.find((c) => c.slug === sp.categoria);

  const supabase = await createClient();
  let query = supabase.from("products").select(CARD_SELECT).eq("active", true).limit(500);
  if (cat) query = query.eq("category_id", cat.id);
  else query = query.in("category_id", categories.map((c) => c.id));
  if (q) {
    const safe = q.replace(/[,()%*\\]/g, " ");
    query = query.or(`name.ilike.%${safe}%,brand.ilike.%${safe}%`);
  }
  const { data } = await query;
  const all = toCards(data, settings, stock);

  // marcas disponíveis no recorte atual (antes de filtrar por marca)
  const brands = [...new Set(all.map((p) => p.brand).filter((b): b is string => !!b))].sort((a, b) => a.localeCompare(b, "pt-BR"));

  let list = all.filter((p) => {
    if (marcas.length && (!p.brand || !marcas.includes(p.brand))) return false;
    if (precos.length && !precos.some((id) => {
      const r = PRICE_RANGES.find((x) => x.id === id);
      return r && p.price >= r.min && p.price < r.max;
    })) return false;
    if (estoque && p.soldOut) return false;
    if (ofertas && p.off <= 0) return false;
    return true;
  });

  list = [...list].sort((a, b) => {
    if (ordem === "menor") return a.price - b.price;
    if (ordem === "maior") return b.price - a.price;
    if (ordem === "novos") return b.createdAt.localeCompare(a.createdAt);
    // relevância: disponíveis primeiro, depois ofertas, depois mais novos
    return Number(a.soldOut) - Number(b.soldOut) || b.off - a.off || b.createdAt.localeCompare(a.createdAt);
  });

  const shown = list.slice(0, pagina * PAGE_SIZE);
  const title = q ? `Resultados para “${q}”` : cat?.name ?? (ofertas ? "Ofertas" : (area === "solar" ? "Kits de energia solar" : "Todos os produtos"));
  const hasFilters = !!(marcas.length || precos.length || estoque || ofertas);

  const moreParams = new URLSearchParams();
  Object.entries(sp).forEach(([k, v]) => arr(v as string | string[]).forEach((x) => k !== "pagina" && moreParams.append(k, x)));
  moreParams.set("pagina", String(pagina + 1));

  const keep = { q, categoria: cat?.slug };

  return (
    <div className="mx-auto max-w-[1240px] px-6">
      <div className="mt-6 text-[13px] text-muted">
        <Link href="/" className="hover:text-ink">Início</Link> › {cat ? cat.name : "Catálogo"}
      </div>

      <div className="mt-4 grid items-start gap-6 lg:grid-cols-[250px_1fr]">
        <div className="lg:sticky lg:top-20">
        <CollapsibleFilters active={marcas.length + precos.length + (estoque ? 1 : 0) + (ofertas ? 1 : 0) + (cat ? 1 : 0)}>
        <AutoSubmitForm action="/catalogo" className="rounded-2xl bg-white p-5">
          {keep.q && <input type="hidden" name="q" value={keep.q} />}
          {ordem !== "relevancia" && <input type="hidden" name="ordem" value={ordem} />}
          <h3 className="font-display hidden text-lg font-semibold lg:block">Filtros</h3>

          <FilterGroup title="Categoria">
            <label className="flex items-center gap-2.5 py-1 text-sm text-ink-2">
              <input type="radio" name="categoria" value="" defaultChecked={!cat} className="h-4 w-4 accent-brand" /> Todas
            </label>
            {categories.map((c) => (
              <label key={c.id} className="flex items-center gap-2.5 py-1 text-sm text-ink-2">
                <input type="radio" name="categoria" value={c.slug} defaultChecked={cat?.id === c.id} className="h-4 w-4 accent-brand" /> {c.name}
              </label>
            ))}
          </FilterGroup>

          {brands.length > 0 && (
            <FilterGroup title="Marca">
              {brands.map((b) => (
                <label key={b} className="flex items-center gap-2.5 py-1 text-sm text-ink-2">
                  <input type="checkbox" name="marca" value={b} defaultChecked={marcas.includes(b)} className="h-4 w-4 accent-brand" /> {b}
                </label>
              ))}
            </FilterGroup>
          )}

          <FilterGroup title="Preço">
            {PRICE_RANGES.map((r) => (
              <label key={r.id} className="flex items-center gap-2.5 py-1 text-sm text-ink-2">
                <input type="checkbox" name="preco" value={r.id} defaultChecked={precos.includes(r.id)} className="h-4 w-4 accent-brand" /> {r.label}
              </label>
            ))}
          </FilterGroup>

          <FilterGroup title="Disponibilidade">
            <label className="flex items-center gap-2.5 py-1 text-sm text-ink-2">
              <input type="checkbox" name="estoque" value="1" defaultChecked={estoque} className="h-4 w-4 accent-brand" /> Pronta entrega
            </label>
            <label className="flex items-center gap-2.5 py-1 text-sm text-ink-2">
              <input type="checkbox" name="ofertas" value="1" defaultChecked={ofertas} className="h-4 w-4 accent-brand" /> Só ofertas
            </label>
          </FilterGroup>

          <noscript>
            <button className="mt-4 w-full rounded-full bg-ink py-2 text-sm font-semibold text-white">Aplicar</button>
          </noscript>
          {hasFilters && (
            <Link
              href={`/catalogo?${new URLSearchParams(Object.entries(keep).filter(([, v]) => v) as [string, string][])}`}
              className="mt-4 block text-center text-[13px] font-semibold text-brand-700"
            >
              Limpar filtros
            </Link>
          )}
        </AutoSubmitForm>
        </CollapsibleFilters>
        </div>

        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-[clamp(22px,2.6vw,30px)] font-bold tracking-tight">{title}</h1>
              <span className="text-[13px] text-muted">
                {list.length} produto{list.length === 1 ? "" : "s"}
              </span>
            </div>
            <AutoSubmitForm action="/catalogo">
              {Object.entries(sp).map(([k, v]) =>
                k === "ordem" || k === "pagina" ? null : arr(v as string | string[]).map((x) => <input key={k + x} type="hidden" name={k} value={x} />)
              )}
              <select
                name="ordem"
                defaultValue={ordem}
                className="rounded-full border border-line bg-white px-4 py-2 text-sm outline-none focus:border-brand"
              >
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </AutoSubmitForm>
          </div>

          {shown.length === 0 ? (
            <div className="rounded-3xl border border-line bg-white px-6 py-16 text-center">
              <div className="text-4xl">🔍</div>
              <p className="mt-3 font-semibold">Nenhum produto encontrado.</p>
              <p className="mt-1 text-sm text-muted">Tente tirar algum filtro ou buscar por outro termo.</p>
            </div>
          ) : (
            <ProductGrid products={shown} />
          )}

          {shown.length < list.length && (
            <div className="mt-8 text-center">
              <Link href={`/catalogo?${moreParams}`} scroll={false} className="inline-flex rounded-full border border-line bg-white px-6 py-3 text-sm font-semibold hover:shadow-md">
                Carregar mais ({list.length - shown.length})
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="mt-4 border-t border-line-2 pt-3">
      <legend className="sr-only">{title}</legend>
      <h4 className="mb-1.5 text-[13px] font-semibold">{title}</h4>
      {children}
    </fieldset>
  );
}
