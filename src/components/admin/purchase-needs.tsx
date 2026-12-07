import Link from "next/link";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { fmtDate } from "@/lib/format";
import { stockEntry } from "@/app/admin/estoque/actions";
import { MoneyInput } from "./money-input";
import { Card, btn, inputCls } from "./ui";

type Row = {
  quote_id: string;
  store_id: string;
  variant_id: string;
  needed: number;
  reserved: number;
  variant: { name: string; product: { name: string } | null } | null;
  quote: { code: string | null; name: string; closed_at: string | null } | null;
  store: { name: string } | null;
};
type Part = { variantId: string; label: string; falta: number; quotes: { id: string; code: string; client: string; closed: string | null; falta: number }[] };

/**
 * "O que comprar" (07/12/2026): pedidos solares Fechados esperando material, por loja e por peça, com os pedidos
 * (cliente, data do fechamento, quanto falta em cada um) e a entrada no estoque ali mesmo (quem pode lançar estoque).
 * A entrada já reserva para os pedidos, do mais antigo para o mais novo (0068). Componente de servidor.
 */
export async function PurchaseNeeds({ storeIds, className = "" }: { storeIds: string[] | null; className?: string }) {
  const me = await getStaff();
  const canEntry = !!me && can(me, "inventory", "write");
  let q = createServiceClient()
    .from("solar_quote_parts")
    .select(
      "quote_id, store_id, variant_id, needed, reserved, variant:product_variants(name, product:products(name)), quote:solar_quotes(code, name, closed_at), store:stores(name)"
    )
    .eq("status", "reservado");
  if (storeIds) q = q.in("store_id", storeIds);
  const { data } = await q;
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.reserved < r.needed);
  if (!rows.length) return null;

  const stores = new Map<string, { name: string; parts: Map<string, Part> }>();
  for (const r of rows) {
    const s = stores.get(r.store_id) ?? { name: r.store?.name ?? "Loja", parts: new Map<string, Part>() };
    const label = `${r.variant?.product?.name ?? "Peça"}${r.variant && r.variant.name !== "Padrão" ? ` · ${r.variant.name}` : ""}`;
    const p = s.parts.get(r.variant_id) ?? { variantId: r.variant_id, label, falta: 0, quotes: [] };
    const falta = r.needed - r.reserved;
    p.falta += falta;
    p.quotes.push({
      id: r.quote_id,
      code: r.quote?.code ?? "pedido",
      client: r.quote?.name ?? "",
      closed: r.quote?.closed_at ? fmtDate(r.quote.closed_at, "") : null,
      falta,
    });
    s.parts.set(r.variant_id, p);
    stores.set(r.store_id, s);
  }
  const quoteCount = new Set(rows.map((r) => r.quote_id)).size;

  return (
    <div id="comprar" className={`scroll-mt-20 ${className}`}>
      <Card className="p-4 ring-1 ring-red/30 sm:p-5">
        <h3 className="font-display text-base font-bold">🛒 {quoteCount} pedido(s) fechado(s) aguardando material</h3>
        <p className="mt-1 text-[13px] text-muted">
          Comprar para atender as vendas fechadas. Ao dar entrada no estoque da loja, a reserva é feita sozinha, do
          pedido mais antigo para o mais novo.
        </p>
        {[...stores.entries()].map(([storeId, s]) => (
          <section key={storeId} className="mt-4">
            <h4 className="text-[12px] font-semibold uppercase tracking-wide text-muted">🏬 {s.name}</h4>
            <ul className="mt-2 space-y-3">
              {[...s.parts.values()]
                .sort((a, b) => b.falta - a.falta)
                .map((p) => (
                  <li key={p.variantId} className="rounded-xl border border-line-2 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <b className="text-[14px]">{p.label}</b>
                      <b className="text-red">comprar {p.falta}</b>
                    </div>
                    <ul className="mt-1 space-y-0.5 text-[12.5px] text-muted">
                      {p.quotes.map((x) => (
                        <li key={x.id}>
                          <Link href={`/admin/solar/${x.id}`} className="font-semibold text-ink hover:text-brand-700 hover:underline">
                            {x.code}
                          </Link>
                          {x.client && ` · ${x.client}`}
                          {x.closed && ` · fechado em ${x.closed}`} · faltam {x.falta}
                        </li>
                      ))}
                    </ul>
                    {canEntry && (
                      <form action={stockEntry} className="mt-2 grid gap-2 sm:grid-cols-[90px_170px_auto]">
                        <input type="hidden" name="store_id" value={storeId} />
                        <input type="hidden" name="variant_id" value={p.variantId} />
                        <input type="hidden" name="reference" value={`Compra para ${p.quotes.map((x) => x.code).join(", ")}`} />
                        <input name="quantity" type="number" min={1} defaultValue={p.falta} required className={inputCls} aria-label="Quantidade que chegou" />
                        <MoneyInput name="unit_price" placeholder="Custo un. (opcional)" />
                        <button className={btn("dark", "sm")}>Dar entrada no estoque</button>
                      </form>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </Card>
    </div>
  );
}
