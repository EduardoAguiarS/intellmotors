import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ADJUST_REASONS, MOVEMENT_LABEL } from "@/lib/inventory";
import { brl, centsToInput, fmtDayTime } from "@/lib/format";
import { MoneyInput } from "@/components/admin/money-input";
import { getStoreScope, storeFilterIds, workingStore } from "@/lib/admin-store";
import { getAdminAreaCookie } from "@/lib/admin-area-server";
import { Card, Chip, Field, Flash, Hint, PageHeader, Section, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { PurchaseNeeds } from "@/components/admin/purchase-needs";
import { BillFileInput } from "@/components/admin/bill-file-input";
import { stockAdjust, stockEntry, stockSetCosts, stockTransfer } from "./actions";

export const metadata = { title: "Estoque" };

/*
 * Multiloja: com uma loja escolhida (ou para quem tem uma só), os números são DA LOJA (store_stock).
 * Em "Todas as lojas", são o total da rede (soma de store_stock) com o quanto cada loja tem embaixo;
 * a entrada pede a loja e o ajuste pede para escolher a loja no seletor (contagem é de uma loja física).
 * Fase 3: "Transferir" (com 2+ lojas) move o disponível de uma loja para outra na hora (transfer_stock, 0045).
 */

type Variant = {
  id: string;
  name: string;
  sku: string | null;
  stock: number;
  reserved: number;
  min_stock: number | null;
  active: boolean | null;
  price_cents: number;
  promo_price_cents: number | null;
  product: { id: string; name: string; active: boolean | null; category_id: string | null } | null;
};

type Movement = {
  id: number;
  quantity: number;
  reason: string;
  unit_cost_cents: number | null;
  note: string | null;
  invoice_number: string | null;
  invoice_path: string | null;
  actor: string | null;
  created_at: string;
  order: { id: string; number: number } | null;
  store: { name: string } | null;
  variant: { name: string; product: { name: string } | null } | null;
};

type StockRow = { variant_id: string; store_id: string; stock: number; reserved: number; min_stock: number | null };

const fmt = (iso: string) => fmtDayTime(iso); // horário de Brasília sempre
const label = (v: Variant) => `${v.product?.name ?? "?"}${v.name !== "Padrão" ? ` · ${v.name}` : ""}`;
/** "Intell Presidente Venceslau" → "Presidente Venceslau" (etiquetas curtas) */
const shortName = (name: string) => name.replace(/^Intell\s+/i, "");

type SP = { q?: string; filtro?: string; variante?: string; qtd?: string; ref?: string; loja?: string; ajustar?: string; transferir?: string; custos?: string; ok?: string; erro?: string };

export default async function EstoquePage({ searchParams }: { searchParams: Promise<SP> }) {
  const staff = await requirePermission("inventory", "read");
  const canWrite = can(staff, "inventory", "write");
  const canCost = can(staff, "costs", "read"); // custo e margem: só quem tem a área "Custo e margem" (0059)
  const canCostWrite = can(staff, "costs", "write"); // informar custo do que já está na prateleira (0060)
  const { q = "", filtro = "todos", variante, ajustar, transferir, custos, ok, erro, qtd, ref, loja } = await searchParams;
  const supabase = await createClient();
  const db = createServiceClient();

  const scope = await getStoreScope(staff.user_id);
  const store = scope.current; // null = "Todas as lojas"
  const storeIds = storeFilterIds(scope);
  const showBreakdown = scope.multi && !store;
  const entryDefault = workingStore(scope);
  const area = await getAdminAreaCookie(); // Solar = peças; Mobilidade = produtos da loja; Geral = tudo
  const solar = area === "solar";

  let stockQuery = db.from("store_stock").select("variant_id, store_id, stock, reserved, min_stock");
  if (storeIds) stockQuery = stockQuery.in("store_id", storeIds);
  let alertsQuery = db.from("stock_alerts").select("variant_id").is("notified_at", null);
  if (storeIds) alertsQuery = alertsQuery.in("store_id", storeIds);
  let costQuery = db.from("store_stock_cost").select("variant_id, store_id, avg_cost_cents");
  if (storeIds) costQuery = costQuery.in("store_id", storeIds);
  type CostRow = { variant_id: string; store_id: string; avg_cost_cents: number };
  const costPromise: PromiseLike<CostRow[]> = canCost ? costQuery.then((r) => r.data ?? []) : Promise.resolve([]);

  const [{ data: vData }, { data: sData }, { data: alerts }, { data: cData }, costRows] = await Promise.all([
    supabase.from("product_variants").select("id, name, sku, stock, reserved, min_stock, active, price_cents, promo_price_cents, product:products(id, name, active, category_id)"),
    stockQuery,
    alertsQuery,
    supabase.from("categories").select("id, area, site_visible"),
    costPromise,
  ]);
  const waiting = new Map<string, number>();
  (alerts ?? []).forEach((a) => waiting.set(a.variant_id, (waiting.get(a.variant_id) ?? 0) + 1));

  const stockRows = (sData ?? []) as StockRow[];
  // por loja: uma linha por variação; quem ainda não tem linha na loja tem saldo zero
  const ofStore = new Map(stockRows.filter((r) => store && r.store_id === store.id).map((r) => [r.variant_id, r]));
  const breakdown = new Map<string, StockRow[]>();
  for (const r of stockRows) breakdown.set(r.variant_id, [...(breakdown.get(r.variant_id) ?? []), r]);

  // custo médio do item: na loja escolhida, o da loja; em "Todas as lojas", a média das lojas pesada pelo saldo
  const costOf = new Map<string, number>();
  const costByVariant = new Map<string, CostRow[]>();
  for (const c of costRows) costByVariant.set(c.variant_id, [...(costByVariant.get(c.variant_id) ?? []), c]);
  for (const [vid, rows] of costByVariant) {
    if (store) {
      const r = rows.find((x) => x.store_id === store.id);
      if (r) costOf.set(vid, r.avg_cost_cents);
      continue;
    }
    const stockAt = (sid: string) => breakdown.get(vid)?.find((x) => x.store_id === sid)?.stock ?? 0;
    const qty = rows.reduce((n, r) => n + stockAt(r.store_id), 0);
    costOf.set(vid, qty > 0 ? Math.round(rows.reduce((n, r) => n + stockAt(r.store_id) * r.avg_cost_cents, 0) / qty) : rows[0].avg_cost_cents);
  }
  const priceOf = (v: Variant) => v.promo_price_cents ?? v.price_cents;
  const marginOf = (v: Variant) => {
    const c = costOf.get(v.id);
    const p = priceOf(v);
    return c == null || !p ? null : (p - c) / p;
  };

  const allVariants = ((vData ?? []) as unknown as Variant[]).map((v) => {
    if (!store) {
      // todas as lojas: total da rede = soma das lojas (o número da variação é o da loja que vende pelo site)
      const rows = breakdown.get(v.id) ?? [];
      return {
        ...v,
        stock: rows.reduce((n, r) => n + r.stock, 0),
        reserved: rows.reduce((n, r) => n + r.reserved, 0),
      };
    }
    const r = ofStore.get(v.id);
    return { ...v, stock: r?.stock ?? 0, reserved: r?.reserved ?? 0, min_stock: r?.min_stock ?? v.min_stock };
  });

  // painel por área: Solar = peças e materiais (categorias fora do site); Mobilidade = produtos da loja; Geral = tudo.
  // Kits solares não têm estoque próprio (são montados com as peças): não entram em nenhuma das duas.
  // Um item pedido pelo link (aviso de estoque, "Entrada", "Ajustar") sempre aparece, seja qual for a área.
  const cats = new Map((cData ?? []).map((c) => [c.id, c]));
  const catOf = (v: Variant) => cats.get(v.product?.category_id ?? "");
  const isPeca = (v: Variant) => catOf(v)?.site_visible === false;
  const isSolarKit = (v: Variant) => catOf(v)?.area === "solar" && catOf(v)?.site_visible !== false;
  const requested = ajustar ?? transferir ?? variante;
  const all = allVariants.filter(
    (v) => v.id === requested || (solar ? isPeca(v) : area === "mobilidade" ? !isPeca(v) && !isSolarKit(v) : true)
  );

  let variants = all.slice().sort((a, b) => label(a).localeCompare(label(b), "pt-BR"));
  const term = q.trim().toLowerCase();
  if (term) variants = variants.filter((v) => label(v).toLowerCase().includes(term) || v.sku?.toLowerCase().includes(term));
  const avail = (v: Variant) => v.stock - v.reserved;
  if (filtro === "baixo") variants = variants.filter((v) => avail(v) > 0 && avail(v) <= (v.min_stock ?? 0));
  if (filtro === "esgotado") variants = variants.filter((v) => avail(v) <= 0);

  const selected = all.find((v) => v.id === (ajustar ?? transferir ?? variante));
  const adjusting = ajustar && store ? all.find((v) => v.id === ajustar) : undefined;

  // transferência entre lojas (fase 3): saldo disponível da variação em cada loja que a pessoa vê
  const transferring = transferir && scope.multi ? all.find((v) => v.id === transferir) : undefined;
  let transferStock: { id: string; name: string; active: boolean; avail: number }[] = [];
  if (transferring) {
    const { data: tData } = await db.from("store_stock").select("store_id, stock, reserved").eq("variant_id", transferring.id);
    transferStock = scope.stores.map((s) => {
      const r = (tData ?? []).find((x) => x.store_id === s.id);
      return { id: s.id, name: s.name, active: s.active, avail: r ? r.stock - r.reserved : 0 };
    });
  }
  // origem: a loja do seletor; em "Todas as lojas", a que tem mais disponível. Destino: a primeira outra loja ativa
  const transferFrom =
    (store ? transferStock.find((s) => s.id === store.id) : undefined) ?? [...transferStock].sort((a, b) => b.avail - a.avail)[0];
  const transferTo = transferStock.find((s) => s.active && s.id !== transferFrom?.id);

  let mq = db
    .from("inventory_movements")
    .select("id, quantity, reason, note, unit_cost_cents, invoice_number, invoice_path, actor, created_at, order:orders(id, number), store:stores(name), variant:product_variants(name, product:products(name))")
    .order("created_at", { ascending: false })
    .limit(30);
  if (selected) mq = mq.eq("variant_id", selected.id);
  // movimentações só dos itens da área
  else if (solar || area === "mobilidade") mq = mq.in("variant_id", all.length ? all.map((v) => v.id) : ["00000000-0000-0000-0000-000000000000"]);
  if (storeIds) mq = mq.in("store_id", storeIds);
  const [{ data: mData }, { data: staffNames }] = await Promise.all([mq, db.from("staff_users").select("user_id, display_name")]);
  const movements = (mData ?? []) as unknown as Movement[];
  // NF da compra (0074): link temporário (1 h) da foto/PDF da nota
  const invoiceUrl = new Map<number, string>();
  await Promise.all(
    movements
      .filter((m) => m.invoice_path)
      .map(async (m) => {
        const { data: s } = await db.storage.from("sale-files").createSignedUrl(m.invoice_path!, 3600);
        if (s?.signedUrl) invoiceUrl.set(m.id, s.signedUrl);
      })
  );
  const nameOf = new Map((staffNames ?? []).map((s) => [s.user_id, s.display_name ?? "Equipe"]));

  const counts = {
    baixo: all.filter((v) => avail(v) > 0 && avail(v) <= (v.min_stock ?? 0)).length,
    esgotado: all.filter((v) => avail(v) <= 0).length,
  };

  // números de gestão (só com custo): valor do estoque pelo custo, lucro bruto se vender tudo pelo preço atual,
  // e quantos itens têm saldo mas ainda não têm custo (entraram antes do custo existir)
  const stockValue = all.reduce((n, v) => n + Math.max(v.stock, 0) * (costOf.get(v.id) ?? 0), 0);
  const grossProfit = all.reduce((n, v) => {
    const c = costOf.get(v.id);
    return c == null || !priceOf(v) ? n : n + Math.max(v.stock, 0) * (priceOf(v) - c);
  }, 0);
  const noCost = all.filter((v) => v.stock > 0 && !costOf.has(v.id)).length;

  // "Informar custo" (0060): itens da tela, primeiro os sem custo e com saldo
  const costing = custos === "1" && canCostWrite;
  const costList = variants
    .slice()
    .sort((a, b) => Number(costOf.has(a.id)) - Number(costOf.has(b.id)) || Number(b.stock > 0) - Number(a.stock > 0));

  return (
    <>
      <PageHeader
        title={solar ? "Estoque de peças" : "Estoque"}
        desc={
          scope.multi ? (
            <>
              O saldo só muda por movimentação: entrada, venda, reserva, devolução, ajuste ou transferência ·{" "}
              <b className="text-ink">🏬 {store?.name ?? "Todas as lojas (total da rede)"}</b>
            </>
          ) : (
            "O saldo só muda por movimentação: entrada, venda, reserva, devolução ou ajuste."
          )
        }
        actions={
          (canCostWrite || (canWrite && !solar)) && (
            <div className="flex flex-wrap gap-2">
              {canCostWrite && <Link href="/admin/estoque?custos=1#custos" className={btn("default", "sm")}>Informar custo</Link>}
              {canWrite && !solar && <Link href="/admin/pedidos/novo" className={btn("default", "sm")}>+ Venda manual</Link>}
            </div>
          )
        }
      />
      <Flash ok={ok} erro={erro} />
      {area !== "mobilidade" && <PurchaseNeeds storeIds={storeIds} className="mb-5" />}

      {canCost && (
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Valor do estoque (custo)</span>
            <b className="mt-1 block text-xl">{brl(stockValue)}</b>
            <span className="block text-xs text-muted">{store ? store.name : "Todas as lojas"}</span>
          </Card>
          <Card className="p-4">
            <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Lucro bruto possível</span>
            <b className={`mt-1 block text-xl ${grossProfit < 0 ? "text-red" : ""}`}>{brl(grossProfit)}</b>
            <span className="block text-xs text-muted">Vendendo o saldo pelo preço atual</span>
          </Card>
          <Card className="p-4">
            <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Itens sem custo</span>
            <b className={`mt-1 block text-xl ${noCost > 0 ? "text-amber" : ""}`}>{noCost}</b>
            <span className="block text-xs text-muted">{noCost > 0 ? "Com saldo e sem custo" : "Tudo com custo"}</span>
            {noCost > 0 && canCostWrite && (
              <Link href="/admin/estoque?custos=1#custos" className="mt-1 inline-block text-[13px] font-semibold text-brand-700">
                Informar custos →
              </Link>
            )}
          </Card>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
        <div className="space-y-5">
          {costing && (
            <div id="custos" className="scroll-mt-24">
              <Card className="p-6">
                <form action={stockSetCosts}>
                  <Section
                    first
                    title="Informar custo"
                    desc="Custo por unidade do que já está na prateleira. Não muda o saldo e fica no histórico com o seu nome. Só os campos preenchidos são salvos."
                  >
                    {store || !scope.multi ? (
                      <input type="hidden" name="store_id" value={entryDefault?.id ?? ""} />
                    ) : (
                      <Field label="Aplicar em" required>
                        <select name="store_id" required defaultValue="todas" className={inputCls}>
                          <option value="todas">Todas as minhas lojas</option>
                          {scope.stores.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                      </Field>
                    )}
                    <table className="rtable mt-3 w-full text-sm">
                      <tbody>
                        {costList.map((v) => (
                          <tr key={v.id} className="border-t border-line-2">
                            <td data-main className="py-2 pr-3">
                              <span className="font-medium">{label(v)}</span>
                              <span className="block text-xs text-muted">
                                saldo {v.stock} · venda {priceOf(v) ? brl(priceOf(v)) : "—"}
                                {costOf.has(v.id) ? ` · custo atual ${brl(costOf.get(v.id) ?? 0)}` : " · sem custo"}
                              </span>
                            </td>
                            <td data-label="Custo / un." className="w-40 py-2">
                              <MoneyInput name={`cost_${v.id}`} placeholder={costOf.has(v.id) ? centsToInput(costOf.get(v.id)) : "0,00"} aria-label={`Custo por unidade de ${label(v)}`} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {costList.length === 0 && <p className="mt-3 text-sm text-muted">Nenhum item nesta tela.</p>}
                    <div className="mt-5 flex gap-2">
                      <SubmitButton className={btn("primary")}>Salvar custos</SubmitButton>
                      <Link href="/admin/estoque" className={btn("ghost")}>Fechar</Link>
                    </div>
                  </Section>
                </form>
              </Card>
            </div>
          )}
          <Card>
            <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
              <input name="q" defaultValue={q} placeholder={solar ? "Buscar peça ou SKU…" : "Buscar produto ou SKU…"} className={`${inputCls} sm:max-w-[260px]`} />
              <select name="filtro" defaultValue={filtro} className={`${inputCls} min-w-0 flex-1 sm:w-auto sm:flex-none`}>
                <option value="todos">Todos</option>
                <option value="baixo">No mínimo ou abaixo ({counts.baixo})</option>
                <option value="esgotado">Esgotados ({counts.esgotado})</option>
              </select>
              <button className={btn("dark", "sm")}>Filtrar</button>
            </form>
            <div className="overflow-x-auto">
              <table className="rtable w-full text-sm">
                <thead>
                  <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 font-semibold">Item</th>
                    <th className="px-4 py-3 text-right font-semibold">Físico</th>
                    <th className="px-4 py-3 text-right font-semibold">Reservado</th>
                    <th className="px-4 py-3 font-semibold">Disponível</th>
                    <th className="px-4 py-3 text-right font-semibold">Mín.</th>
                    {canCost && <th className="px-4 py-3 text-right font-semibold">Custo médio</th>}
                    {canCost && <th className="px-4 py-3 text-right font-semibold">Margem</th>}
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {variants.map((v) => {
                    const a = avail(v);
                    const tone = a <= 0 ? "bad" : a <= (v.min_stock ?? 0) ? "warn" : "ok";
                    const w = waiting.get(v.id) ?? 0;
                    const inactive = v.active === false || v.product?.active === false;
                    const perStore = breakdown.get(v.id) ?? [];
                    return (
                      <tr
                        key={v.id}
                        className={`border-t border-line-2 ${v.id === selected?.id ? "bg-brand-50" : a <= 0 ? "bg-red/5" : a <= (v.min_stock ?? 0) ? "bg-amber/5" : ""} ${inactive ? "text-muted" : ""}`}
                      >
                        <td data-main className="px-4 py-3">
                          <Link href={`/admin/produtos/${v.product?.id}`} className="font-medium hover:text-brand-700">{label(v)}</Link>
                          <span className="block text-xs text-muted">
                            {v.sku ?? "sem SKU"}
                            {inactive && " · inativo"}
                          </span>
                          {/* todas as lojas: quanto cada loja tem disponível */}
                          {showBreakdown && (
                            <span className="mt-1 block text-xs text-ink-2">
                              {scope.stores
                                .map((s) => {
                                  const r = perStore.find((x) => x.store_id === s.id);
                                  return `${shortName(s.name)} ${r ? r.stock - r.reserved : 0}`;
                                })
                                .join(" · ")}
                            </span>
                          )}
                        </td>
                        <td data-label="Físico" className="px-4 py-3 text-right">{v.stock}</td>
                        <td data-label="Reservado" className="px-4 py-3 text-right">{v.reserved || "—"}</td>
                        <td data-label="Disponível" className="px-4 py-3">
                          <Chip tone={tone}>{a}</Chip>
                          {w > 0 && <span className="ml-1.5 text-xs font-semibold text-red">🔔 {w} no avise-me</span>}
                        </td>
                        <td data-label="Mínimo" className="px-4 py-3 text-right text-muted">{v.min_stock ?? "—"}</td>
                        {canCost && (
                          <td data-label="Custo médio" className="px-4 py-3 text-right">
                            {costOf.has(v.id) ? brl(costOf.get(v.id) ?? 0) : <span className="text-muted">—</span>}
                          </td>
                        )}
                        {canCost && (
                          <td data-label="Margem" className="px-4 py-3 text-right" title={priceOf(v) ? `Venda ${brl(priceOf(v))}` : "Sem preço de venda"}>
                            {(() => {
                              const m = marginOf(v);
                              if (m == null) return <span className="text-muted">—</span>;
                              const tone = m < 0.1 ? "text-red" : m < 0.25 ? "text-amber" : "text-green";
                              return <span className={`font-semibold ${tone}`}>{Math.round(m * 100)}%</span>;
                            })()}
                          </td>
                        )}
                        <td data-actions className="px-4 py-3 text-right">
                          {canWrite && (
                            <div className="flex justify-end gap-1.5">
                              {/* #formulario: no celular o formulário fica abaixo da lista; o link rola até ele */}
                              <Link href={`/admin/estoque?variante=${v.id}#formulario`} className={btn(a <= 0 ? "primary" : "default", "sm")}>
                                {a <= 0 ? "Repor" : "Entrada"}
                              </Link>
                              {store && (
                                <Link href={`/admin/estoque?ajustar=${v.id}#formulario`} className={btn("ghost", "sm")}>Ajustar</Link>
                              )}
                              {scope.multi && (
                                <Link href={`/admin/estoque?transferir=${v.id}#formulario`} className={btn("ghost", "sm")}>Transferir</Link>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {variants.length === 0 && (
              <p className="p-6 text-sm text-muted">
                {solar ? "Nenhuma peça por aqui. Cadastre em Solar → Peças e materiais e registre a entrada nesta tela." : "Nenhum item encontrado."}
              </p>
            )}
          </Card>

          <Card className="p-6">
            <Section first title={selected ? `Movimentações · ${label(selected)}` : "Movimentações recentes"}>
              {selected && <Link href="/admin/estoque" className="text-[13px] font-semibold text-brand-700">ver todas</Link>}
              {movements.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Nenhuma movimentação ainda.</p>
              ) : (
                <table className="rtable mt-3 w-full text-sm">
                  <tbody>
                    {movements.map((m) => {
                      const ml = MOVEMENT_LABEL[m.reason] ?? { label: m.reason, tone: "neutral" as const };
                      // reserva/devolução de reserva entram com 0 no físico; a quantidade real vem na nota
                      const qty = m.quantity === 0 ? "—" : `${m.quantity > 0 ? "+" : ""}${m.quantity}`;
                      return (
                        <tr key={m.id} className="border-b border-line-2 align-top last:border-0 max-md:!px-0">
                          <td data-label="Quando" className="whitespace-nowrap py-2 pr-3 text-muted">{fmt(m.created_at)}</td>
                          <td data-main className="py-2 pr-3">
                            {!selected && <span className="block font-medium">{m.variant?.product?.name}{m.variant?.name !== "Padrão" && ` · ${m.variant?.name}`}</span>}
                            <span className="text-xs text-muted">
                              {showBreakdown && m.store && <b className="font-semibold text-ink-2">🏬 {shortName(m.store.name)} · </b>}
                              {m.note}
                              {m.invoice_number && <>{m.note ? " · " : ""}NF {m.invoice_number}</>}
                              {invoiceUrl.has(m.id) && (
                                <> · <a href={invoiceUrl.get(m.id)} target="_blank" rel="noopener" className="font-semibold text-brand-700">📄 ver a nota</a></>
                              )}
                              {m.order && (
                                <> · <Link href={`/admin/pedidos/${m.order.id}`} className="font-semibold text-brand-700">#{m.order.number}</Link></>
                              )}
                              {m.actor && nameOf.has(m.actor) && <> · por {nameOf.get(m.actor)}</>}
                              {canCost && m.unit_cost_cents != null && <> · custo {brl(m.unit_cost_cents)}/un.</>}
                            </span>
                          </td>
                          <td data-label="Tipo" className="py-2 pr-3"><Chip tone={ml.tone}>{ml.label}</Chip></td>
                          <td data-label="Quantidade" className={`py-2 text-right font-semibold ${m.quantity > 0 ? "text-green" : m.quantity < 0 ? "text-red" : "text-muted"}`}>{qty}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </Section>
          </Card>
        </div>

        <div id="formulario" className="scroll-mt-24 space-y-5 xl:sticky xl:top-6">
          {canWrite && !adjusting && !transferring && (
            <Card className="p-6">
              <form action={stockEntry} key={variante ?? "entrada"}>
                <Section
                  first
                  title="Entrada de estoque"
                  desc={store && scope.multi ? `Mercadoria que chegou em ${store.name}. O saldo sobe na hora.` : "Mercadoria que chegou. O saldo físico sobe na hora."}
                >
                  {/* loja: a escolhida no seletor; em "Todas as lojas", escolhe aqui */}
                  {store || !scope.multi ? (
                    <input type="hidden" name="store_id" value={(loja && scope.stores.some((s) => s.id === loja) ? loja : entryDefault?.id) ?? ""} />
                  ) : (
                    <Field label="Loja" required>
                      <select name="store_id" required defaultValue={loja && scope.stores.some((s) => s.id === loja) ? loja : entryDefault?.id} className={inputCls}>
                        {scope.stores.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <Field label={solar ? "Peça" : "Produto / variação"} required>
                    <select name="variant_id" required defaultValue={variante ?? ""} className={inputCls}>
                      <option value="" disabled>Escolha…</option>
                      {all
                        .slice()
                        .sort((a, b) => label(a).localeCompare(label(b), "pt-BR"))
                        .map((v) => (
                          <option key={v.id} value={v.id}>{label(v)} (disp. {avail(v)})</option>
                        ))}
                    </select>
                  </Field>
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <Field label="Quantidade" required>
                      <input name="quantity" required inputMode="numeric" placeholder="5" defaultValue={qtd ?? ""} className={inputCls} />
                    </Field>
                    <Field label="Número da NF">
                      <input name="invoice_number" placeholder="4412" maxLength={60} className={inputCls} />
                      <input type="hidden" name="reference" value={ref ?? ""} />
                    </Field>
                  </div>
                  <Field label="Foto ou PDF da nota" hint="Opcional. Foto do celular é reduzida sozinha; fica no arquivo privado.">
                    <BillFileInput name="invoice" label="Enviar foto ou PDF da NF" />
                  </Field>
                  <div className="grid gap-x-3 sm:grid-cols-3">
                    <Field label="Valor pago / un.">
                      <MoneyInput name="unit_price" placeholder="0,00" />
                    </Field>
                    <Field label="Frete (total)">
                      <MoneyInput name="freight" placeholder="0,00" />
                    </Field>
                    <Field label="Impostos e outros">
                      <MoneyInput name="taxes" placeholder="0,00" />
                    </Field>
                  </div>
                  <Hint>
                    Com o valor pago, o sistema calcula o custo por unidade (frete e impostos divididos pela quantidade) e atualiza
                    o custo médio da loja. Em branco: a entrada vale só para o saldo.
                  </Hint>
                  <Field label="Observação">
                    <input name="note" placeholder="Ex.: 1 avariado no lote" className={inputCls} />
                  </Field>
                  {/* avise-me por loja (0044): a entrada avisa quem espera esta variação NA LOJA da entrada */}
                  {selected && (waiting.get(selected.id) ?? 0) > 0 && (
                    <p className="mt-4 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] text-blue-800">
                      🔔 <b>{waiting.get(selected.id)} cliente(s)</b> esperam esta variação no avise-me{store ? "" : " (somando as lojas)"}.{" "}
                      Ao registrar a entrada, quem espera nesta loja e tem conta no site recebe o aviso no sininho na hora.
                    </p>
                  )}
                  <SubmitButton className={`${btn("primary")} mt-5 w-full`}>Registrar entrada</SubmitButton>
                </Section>
              </form>
            </Card>
          )}

          {canWrite && adjusting && store && (
            <Card className="p-6">
              <form action={stockAdjust.bind(null, adjusting.id)}>
                <input type="hidden" name="store_id" value={store.id} />
                <Section
                  first
                  title={`Ajustar · ${label(adjusting)}`}
                  desc={`Informe quanto tem de verdade em ${store.name}. O sistema lança a diferença.`}
                >
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                    <div className="rounded-xl bg-bg py-2"><b className="block text-lg">{adjusting.stock}</b>físico</div>
                    <div className="rounded-xl bg-bg py-2"><b className="block text-lg">{adjusting.reserved}</b>reservado</div>
                    <div className="rounded-xl bg-bg py-2"><b className="block text-lg">{avail(adjusting)}</b>disponível</div>
                  </div>
                  <Field label="Contagem real (físico)" required hint="Inclua as unidades separadas para pedidos aguardando pagamento.">
                    <input name="count" required inputMode="numeric" defaultValue={adjusting.stock} className={inputCls} />
                  </Field>
                  <Field label="Motivo" required>
                    <select name="reason" required defaultValue="" className={inputCls}>
                      <option value="" disabled>Escolha…</option>
                      {ADJUST_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </Field>
                  <Field label="Observação">
                    <input name="note" placeholder="Ex.: 1 com risco na pintura" className={inputCls} />
                  </Field>
                  <div className="mt-5 flex gap-2">
                    <SubmitButton className={btn("primary")}>Lançar ajuste</SubmitButton>
                    <Link href="/admin/estoque" className={btn("ghost")}>Cancelar</Link>
                  </div>
                </Section>
              </form>
            </Card>
          )}

          {canWrite && transferring && (
            <Card className="p-6">
              <form action={stockTransfer.bind(null, transferring.id)}>
                <Section
                  first
                  title={`Transferir · ${label(transferring)}`}
                  desc="Sai de uma loja e entra na outra na hora. O total da rede não muda."
                >
                  <p className="mt-3 rounded-xl bg-bg px-3.5 py-2.5 text-[13px] text-ink-2">
                    Disponível agora: {transferStock.map((s) => `${shortName(s.name)} ${s.avail}`).join(" · ")}
                  </p>
                  <div className="grid gap-x-4 sm:grid-cols-2">
                    <Field label="De" required>
                      <select name="from_store" required defaultValue={transferFrom?.id} className={inputCls}>
                        {transferStock.map((s) => (
                          <option key={s.id} value={s.id}>{shortName(s.name)} (disp. {s.avail})</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Para" required>
                      <select name="to_store" required defaultValue={transferTo?.id ?? ""} className={inputCls}>
                        <option value="" disabled>Escolha…</option>
                        {transferStock
                          .filter((s) => s.active)
                          .map((s) => (
                            <option key={s.id} value={s.id}>{shortName(s.name)}</option>
                          ))}
                      </select>
                    </Field>
                  </div>
                  <Field label="Quantidade" required hint="Unidades reservadas para pedidos aguardando pagamento não podem ser transferidas.">
                    <input name="quantity" required inputMode="numeric" placeholder="1" className={inputCls} />
                  </Field>
                  <Field label="Observação">
                    <input name="note" placeholder="Ex.: levado pelo Binho na terça" className={inputCls} />
                  </Field>
                  <div className="mt-5 flex gap-2">
                    <SubmitButton className={btn("primary")}>Transferir</SubmitButton>
                    <Link href="/admin/estoque" className={btn("ghost")}>Cancelar</Link>
                  </div>
                </Section>
              </form>
            </Card>
          )}

          <Card className="p-5">
            <Hint>
              {showBreakdown ? (
                <>
                  Você está vendo o <b>total da rede</b>. Para <b>ajustar por contagem</b>, escolha a loja no seletor: a contagem é
                  sempre de uma loja.
                </>
              ) : solar ? (
                <>
                  Aqui ficam as <b>peças e materiais</b> que montam os kits (placas, inversores, cabos, estruturas). Peça nova:
                  cadastre em <b>Solar → Peças e materiais</b> e registre a entrada aqui.
                </>
              ) : (
                <>
                  Venda feita no WhatsApp ou no balcão? Use <b>+ Venda manual</b>: o pedido fica registrado como pago e o estoque
                  baixa certinho.
                </>
              )}
            </Hint>
          </Card>
        </div>
      </div>
    </>
  );
}
