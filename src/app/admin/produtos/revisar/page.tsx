import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { getAdminAreaCookie } from "@/lib/admin-area-server";
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";
import { centsToInput } from "@/lib/format";
import { pendingLabel, pendingOf } from "@/lib/pending";
import { pendingContext } from "@/lib/pending-server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { Card, Chip, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { MoneyInput } from "@/components/admin/money-input";
import { saveReview } from "./actions";

/*
 * Revisar preços e estoque (17/12/2026, ROADMAP "Decisões de 17/12", item 1). O cadastro começa com fotos, antes de a
 * loja fechar valores: esta tela junta numa tabela só o preço, a quantidade contada e o custo de cada variação da loja
 * escolhida, mais o "Ativo", para fechar tudo numa conversa com a loja. Regras de gravação em ./actions.ts.
 */

export const metadata = { title: "Revisar preços e estoque" };

const LIMIT = 300;

type Row = {
  id: string;
  code: number;
  name: string;
  active: boolean | null;
  quote_only: boolean | null;
  category_id: string | null;
  category: { name: string } | null;
  variants: { id: string; name: string; price_cents: number; active: boolean | null }[];
  images: { id: string }[];
};

type Props = { searchParams: Promise<{ q?: string; cat?: string; ver?: string; ok?: string; erro?: string }> };

export default async function RevisarPage({ searchParams }: Props) {
  const staff = await requirePermission("products", "read");
  const { q = "", cat = "", ver = "pendentes", ok, erro } = await searchParams;
  const canPrice = can(staff, "products", "write");
  const canStock = can(staff, "inventory", "write");
  const canSeeCost = can(staff, "costs", "read");
  const canCost = can(staff, "costs", "write");

  const scope = await getStoreScope(staff.user_id);
  // estoque e custo são da loja: precisa de uma loja escolhida (ou a única da pessoa)
  const store = scope.current ?? (scope.stores.length === 1 ? scope.stores[0] : null);

  const supabase = await createClient();
  const area = await getAdminAreaCookie();
  const { data: cats } = await supabase.from("categories").select("id, name, area, site_visible").order("sort_order");
  const inArea = (c: { area?: string | null }) => !area || area === "geral" || (area === "solar" ? c.area === "solar" : c.area !== "solar");
  const areaCats = (cats ?? []).filter(inArea);

  let query = supabase
    .from("products")
    .select("id, code, name, active, quote_only, category_id, category:categories(name), variants:product_variants(id, name, price_cents, active), images:product_images(id)")
    .order("name")
    .limit(LIMIT);
  const term = q.trim();
  if (/^\d{1,7}$/.test(term)) query = query.or(`code.eq.${term},name.ilike.%${term}%`);
  else if (term) query = query.ilike("name", `%${term}%`);
  if (cat) query = query.eq("category_id", cat);
  else if (area && area !== "geral") {
    const ids = areaCats.map((c) => c.id);
    query = query.in("category_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  }
  const { data, error } = await query;
  const products = (data ?? []) as unknown as Row[];
  const variantIds = products.flatMap((p) => p.variants.map((v) => v.id));

  // saldo e custo da loja escolhida
  const db = createServiceClient();
  const stockMap = new Map<string, { stock: number; reserved: number }>();
  const costMap = new Map<string, number>();
  if (store && variantIds.length) {
    for (let i = 0; i < variantIds.length; i += 100) {
      const ids = variantIds.slice(i, i + 100);
      const [{ data: st }, { data: co }] = await Promise.all([
        db.from("store_stock").select("variant_id, stock, reserved").eq("store_id", store.id).in("variant_id", ids),
        canSeeCost ? db.from("store_stock_cost").select("variant_id, avg_cost_cents").eq("store_id", store.id).in("variant_id", ids) : Promise.resolve({ data: [] }),
      ]);
      for (const r of st ?? []) stockMap.set(r.variant_id, { stock: r.stock, reserved: r.reserved });
      for (const r of (co ?? []) as { variant_id: string; avg_cost_cents: number }[]) costMap.set(r.variant_id, r.avg_cost_cents);
    }
  }
  const ctx = await pendingContext(variantIds, store ? [store.id] : storeFilterIds(scope), canSeeCost);

  const rows = products
    .map((p) => {
      const variants = p.variants.filter((v) => v.active !== false).sort((a, b) => a.name.localeCompare(b.name));
      const pending = pendingOf({
        quoteOnly: !!p.quote_only,
        hasPhoto: p.images.length > 0,
        variants: variants.map((v) => ({ ...v, stock: stockMap.get(v.id)?.stock ?? 0 })),
        neverStocked: ctx.neverStocked,
        costMissing: ctx.costMissing,
      });
      return { ...p, variants, pending };
    })
    .filter((p) => p.variants.length > 0 && (ver === "todos" || p.pending.length > 0));

  const back = new URLSearchParams({ ...(q ? { q } : {}), ...(cat ? { cat } : {}), ...(ver !== "pendentes" ? { ver } : {}) }).toString();
  const editable = canPrice || (store && (canStock || canCost));

  return (
    <>
      <PageHeader
        title="Revisar preços e estoque"
        desc={
          <>
            Preencha o que já sabe e salve tudo de uma vez. Preço vale para todas as lojas; quantidade e custo são de{" "}
            <b className="text-ink">{store ? store.name : "uma loja"}</b>. A quantidade é a contagem na prateleira: o sistema lança a diferença.
          </>
        }
        actions={<Link href="/admin/produtos" className={btn("default", "sm")}>← Produtos</Link>}
      />
      <Flash ok={ok} erro={erro ?? error?.message} />

      {!store && (
        <p className="mb-4 rounded-2xl bg-amber/10 px-4 py-3 text-sm text-[#6b4300]">
          Para lançar quantidade e custo, escolha uma loja no seletor do painel. O preço dá para preencher assim mesmo.
        </p>
      )}

      <Card>
        <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
          <input name="q" defaultValue={q} placeholder="Buscar por nome ou código…" className={`${inputCls} sm:max-w-[260px]`} />
          <select name="cat" defaultValue={cat} className={`${inputCls} min-w-[140px] flex-1 sm:w-auto sm:flex-none`}>
            <option value="">Todas as categorias</option>
            {areaCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select name="ver" defaultValue={ver} className={`${inputCls} min-w-[140px] flex-1 sm:w-auto sm:flex-none`}>
            <option value="pendentes">Só com pendência</option>
            <option value="todos">Todos</option>
          </select>
          <button className={btn("dark", "sm")}>Filtrar</button>
        </form>

        {rows.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="text-4xl">✅</div>
            <p className="mt-3 font-semibold">{ver === "todos" ? "Nenhum produto com esses filtros." : "Nada pendente por aqui."}</p>
            {ver !== "todos" && <p className="mt-1 text-sm text-muted">Todos os produtos têm preço, foto, estoque lançado{canSeeCost ? " e custo" : ""}.</p>}
          </div>
        ) : (
          <form action={saveReview}>
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="store_id" value={store?.id ?? ""} />
            <div className="overflow-x-auto">
              <table className="rtable w-full text-sm">
                <thead>
                  <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 font-semibold">Produto</th>
                    <th className="px-4 py-3 font-semibold">Preço de tabela</th>
                    <th className="px-4 py-3 font-semibold">Quantidade{store ? ` (${store.name})` : ""}</th>
                    {canSeeCost && <th className="px-4 py-3 font-semibold">Custo / un.</th>}
                    <th className="px-4 py-3 font-semibold">Ativo</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.flatMap((p) =>
                    p.variants.map((v, i) => {
                      const st = stockMap.get(v.id) ?? { stock: 0, reserved: 0 };
                      const cost = costMap.get(v.id);
                      const label = p.variants.length === 1 && v.name === "Padrão" ? p.name : `${p.name} · ${v.name}`;
                      return (
                        <tr key={v.id} className={`border-t border-line-2 align-middle ${i > 0 ? "border-dashed" : ""}`}>
                          <td data-main className="px-4 py-3">
                            <input type="hidden" name={`name_${v.id}`} value={label} />
                            <Link href={`/admin/produtos/${p.id}`} className="font-semibold text-ink hover:underline">{label}</Link>
                            <span className="block text-xs text-muted">
                              Cód. {p.code}
                              {p.category?.name ? ` · ${p.category.name}` : ""}
                            </span>
                            {i === 0 && p.pending.length > 0 && (
                              <span className="mt-1 inline-block"><Chip tone="warn">{pendingLabel(p.pending)}</Chip></span>
                            )}
                          </td>
                          <td data-label="Preço" className="px-4 py-3">
                            <input type="hidden" name={`orig_price_${v.id}`} value={v.price_cents > 0 ? centsToInput(v.price_cents) : ""} />
                            {canPrice ? (
                              <MoneyInput name={`price_${v.id}`} defaultCents={v.price_cents || null} placeholder={p.quote_only ? "sob consulta" : "a definir"} className="min-w-[150px]" />
                            ) : (
                              <span>{v.price_cents > 0 ? `R$ ${centsToInput(v.price_cents)}` : "a definir"}</span>
                            )}
                          </td>
                          <td data-label="Quantidade" className="px-4 py-3">
                            {p.quote_only ? (
                              <span className="text-xs text-muted">sai das peças</span>
                            ) : store && canStock ? (
                              <>
                                <input type="hidden" name={`orig_qty_${v.id}`} value={ctx.neverStocked.has(v.id) ? "" : String(st.stock)} />
                                <input
                                  name={`qty_${v.id}`}
                                  inputMode="numeric"
                                  defaultValue={ctx.neverStocked.has(v.id) ? "" : String(st.stock)}
                                  placeholder="contar"
                                  aria-label={`Quantidade de ${label}`}
                                  className={`${inputCls} w-24`}
                                />
                                {st.reserved > 0 && <span className="mt-0.5 block text-[11px] text-muted">{st.reserved} reservada(s)</span>}
                              </>
                            ) : (
                              <span>{store ? st.stock : "—"}</span>
                            )}
                          </td>
                          {canSeeCost && (
                            <td data-label="Custo / un." className="px-4 py-3">
                              {p.quote_only ? (
                                <span className="text-xs text-muted">—</span>
                              ) : store && canCost ? (
                                <>
                                  <input type="hidden" name={`orig_cost_${v.id}`} value={cost != null ? centsToInput(cost) : ""} />
                                  <MoneyInput name={`cost_${v.id}`} defaultCents={cost ?? null} placeholder="custo" className="min-w-[140px]" />
                                </>
                              ) : (
                                <span>{cost != null ? `R$ ${centsToInput(cost)}` : "—"}</span>
                              )}
                            </td>
                          )}
                          <td data-label="Ativo" className="px-4 py-3">
                            {i === 0 && canPrice ? (
                              <label className="inline-flex items-center gap-2">
                                <input type="hidden" name={`name_${p.id}`} value={p.name} />
                                <input type="hidden" name={`orig_site_${p.id}`} value={p.active ? "1" : "0"} />
                                <input type="checkbox" name={`site_${p.id}`} defaultChecked={!!p.active} className="h-4 w-4 accent-blue" />
                                <span className="text-xs text-muted">{p.active ? "ativo" : "inativo"}</span>
                              </label>
                            ) : i === 0 ? (
                              <Chip tone={p.active ? "ok" : "neutral"}>{p.active ? "Ativo" : "Inativo"}</Chip>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {editable && (
              <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-line-2 bg-white/95 px-4 py-3 backdrop-blur">
                <span className="text-xs text-muted">
                  {rows.length} produto(s){products.length === LIMIT ? ` · mostrando os ${LIMIT} primeiros: use a busca ou a categoria` : ""}. Só o que você mudar é salvo.
                </span>
                <button className={btn("primary")}>Salvar tudo</button>
              </div>
            )}
          </form>
        )}
      </Card>
      <p className="mt-3 flex gap-1.5 text-xs text-muted">
        <span>💡</span>
        <span>
          Produto sem preço fica fora do site. Para ativar, preencha o preço e marque “Ativo”. Kits só orçamento podem ficar
          sem preço (aparecem “Sob consulta”). A primeira quantidade lançada numa loja entra como estoque inicial, com o custo
          junto, se preenchido.
        </span>
      </p>
    </>
  );
}
