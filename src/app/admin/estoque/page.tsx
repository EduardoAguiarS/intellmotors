import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ADJUST_REASONS, MOVEMENT_LABEL } from "@/lib/inventory";
import { getStoreScope, storeFilterIds, workingStore } from "@/lib/admin-store";
import { Card, Chip, Field, Flash, Hint, PageHeader, Section, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { stockAdjust, stockEntry } from "./actions";

export const metadata = { title: "Estoque" };

/*
 * Multiloja: com uma loja escolhida (ou para quem tem uma só), os números são DA LOJA (store_stock).
 * Em "Todas as lojas", são o total da rede (soma de store_stock) com o quanto cada loja tem embaixo;
 * a entrada pede a loja e o ajuste pede para escolher a loja no seletor (contagem é de uma loja física).
 */

type Variant = {
  id: string;
  name: string;
  sku: string | null;
  stock: number;
  reserved: number;
  min_stock: number | null;
  active: boolean | null;
  product: { id: string; name: string; active: boolean | null } | null;
};

type Movement = {
  id: number;
  quantity: number;
  reason: string;
  note: string | null;
  actor: string | null;
  created_at: string;
  order: { id: string; number: number } | null;
  store: { name: string } | null;
  variant: { name: string; product: { name: string } | null } | null;
};

type StockRow = { variant_id: string; store_id: string; stock: number; reserved: number; min_stock: number | null };

const fmt = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const label = (v: Variant) => `${v.product?.name ?? "?"}${v.name !== "Padrão" ? ` · ${v.name}` : ""}`;
/** "Intell Presidente Venceslau" → "Presidente Venceslau" (etiquetas curtas) */
const shortName = (name: string) => name.replace(/^Intell\s+/i, "");

type SP = { q?: string; filtro?: string; variante?: string; ajustar?: string; ok?: string; erro?: string };

export default async function EstoquePage({ searchParams }: { searchParams: Promise<SP> }) {
  const staff = await requirePermission("inventory", "read");
  const canWrite = can(staff, "inventory", "write");
  const { q = "", filtro = "todos", variante, ajustar, ok, erro } = await searchParams;
  const supabase = await createClient();
  const db = createServiceClient();

  const scope = await getStoreScope(staff.user_id);
  const store = scope.current; // null = "Todas as lojas"
  const storeIds = storeFilterIds(scope);
  const showBreakdown = scope.multi && !store;
  const entryDefault = workingStore(scope);
  const principal = scope.stores.find((s) => s.is_default) ?? null;

  let stockQuery = db.from("store_stock").select("variant_id, store_id, stock, reserved, min_stock");
  if (storeIds) stockQuery = stockQuery.in("store_id", storeIds);
  let alertsQuery = db.from("stock_alerts").select("variant_id").is("notified_at", null);
  if (storeIds) alertsQuery = alertsQuery.in("store_id", storeIds);

  const [{ data: vData }, { data: sData }, { data: alerts }] = await Promise.all([
    supabase.from("product_variants").select("id, name, sku, stock, reserved, min_stock, active, product:products(id, name, active)"),
    stockQuery,
    alertsQuery,
  ]);
  const waiting = new Map<string, number>();
  (alerts ?? []).forEach((a) => waiting.set(a.variant_id, (waiting.get(a.variant_id) ?? 0) + 1));

  const stockRows = (sData ?? []) as StockRow[];
  // por loja: uma linha por variação; quem ainda não tem linha na loja tem saldo zero
  const ofStore = new Map(stockRows.filter((r) => store && r.store_id === store.id).map((r) => [r.variant_id, r]));
  const breakdown = new Map<string, StockRow[]>();
  for (const r of stockRows) breakdown.set(r.variant_id, [...(breakdown.get(r.variant_id) ?? []), r]);

  const all = ((vData ?? []) as unknown as Variant[]).map((v) => {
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

  let variants = all.slice().sort((a, b) => label(a).localeCompare(label(b), "pt-BR"));
  const term = q.trim().toLowerCase();
  if (term) variants = variants.filter((v) => label(v).toLowerCase().includes(term) || v.sku?.toLowerCase().includes(term));
  const avail = (v: Variant) => v.stock - v.reserved;
  if (filtro === "baixo") variants = variants.filter((v) => avail(v) > 0 && avail(v) <= (v.min_stock ?? 0));
  if (filtro === "esgotado") variants = variants.filter((v) => avail(v) <= 0);

  const selected = all.find((v) => v.id === (ajustar ?? variante));
  const adjusting = ajustar && store ? all.find((v) => v.id === ajustar) : undefined;

  let mq = db
    .from("inventory_movements")
    .select("id, quantity, reason, note, actor, created_at, order:orders(id, number), store:stores(name), variant:product_variants(name, product:products(name))")
    .order("created_at", { ascending: false })
    .limit(30);
  if (selected) mq = mq.eq("variant_id", selected.id);
  if (storeIds) mq = mq.in("store_id", storeIds);
  const [{ data: mData }, { data: staffNames }] = await Promise.all([mq, db.from("staff_users").select("user_id, display_name")]);
  const movements = (mData ?? []) as unknown as Movement[];
  const nameOf = new Map((staffNames ?? []).map((s) => [s.user_id, s.display_name ?? "Equipe"]));

  const counts = {
    baixo: all.filter((v) => avail(v) > 0 && avail(v) <= (v.min_stock ?? 0)).length,
    esgotado: all.filter((v) => avail(v) <= 0).length,
  };

  return (
    <>
      <PageHeader
        title="Estoque"
        desc={
          scope.multi ? (
            <>
              O saldo só muda por movimentação: entrada, venda, reserva, devolução ou ajuste ·{" "}
              <b className="text-ink">🏬 {store?.name ?? "Todas as lojas (total da rede)"}</b>
            </>
          ) : (
            "O saldo só muda por movimentação: entrada, venda, reserva, devolução ou ajuste."
          )
        }
        actions={canWrite && <Link href="/admin/pedidos/novo" className={btn("default", "sm")}>+ Venda manual</Link>}
      />
      <Flash ok={ok} erro={erro} />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_400px]">
        <div className="space-y-5">
          <Card>
            <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
              <input name="q" defaultValue={q} placeholder="Buscar produto ou SKU…" className={`${inputCls} sm:max-w-[260px]`} />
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
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
                              {m.order && (
                                <> · <Link href={`/admin/pedidos/${m.order.id}`} className="font-semibold text-brand-700">#{m.order.number}</Link></>
                              )}
                              {m.actor && nameOf.has(m.actor) && <> · por {nameOf.get(m.actor)}</>}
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
          {canWrite && !adjusting && (
            <Card className="p-6">
              <form action={stockEntry} key={variante ?? "entrada"}>
                <Section
                  first
                  title="Entrada de estoque"
                  desc={store && scope.multi ? `Mercadoria que chegou em ${store.name}. O saldo sobe na hora.` : "Mercadoria que chegou. O saldo físico sobe na hora."}
                >
                  {/* loja: a escolhida no seletor; em "Todas as lojas", escolhe aqui */}
                  {store || !scope.multi ? (
                    <input type="hidden" name="store_id" value={entryDefault?.id ?? ""} />
                  ) : (
                    <Field label="Loja" required>
                      <select name="store_id" required defaultValue={entryDefault?.id} className={inputCls}>
                        {scope.stores.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </Field>
                  )}
                  <Field label="Produto / variação" required>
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
                      <input name="quantity" required inputMode="numeric" placeholder="5" className={inputCls} />
                    </Field>
                    <Field label="NF / referência">
                      <input name="reference" placeholder="NF 4412" className={inputCls} />
                    </Field>
                  </div>
                  <Field label="Observação">
                    <input name="note" placeholder="Ex.: 1 avariado no lote" className={inputCls} />
                  </Field>
                  {/* avise-me: até a etapa 4 o site vende só pela loja principal, então só a entrada nela dispara o aviso */}
                  {selected && (waiting.get(selected.id) ?? 0) > 0 && (
                    <p className="mt-4 rounded-xl bg-blue-50 px-3.5 py-2.5 text-[13px] text-blue-800">
                      🔔 <b>{waiting.get(selected.id)} cliente(s)</b> esperam esta variação no avise-me.{" "}
                      {store || !principal ? (
                        <>Ao registrar a entrada, quem tem conta na loja recebe o aviso no sininho na hora.</>
                      ) : (
                        <>
                          O aviso no sininho sai na hora se a entrada for em <b>{principal.name}</b>, a loja que vende pelo site.
                        </>
                      )}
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

          <Card className="p-5">
            <Hint>
              {showBreakdown ? (
                <>
                  Você está vendo o <b>total da rede</b>. Para <b>ajustar por contagem</b>, escolha a loja no seletor: a contagem é
                  sempre de uma loja.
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
