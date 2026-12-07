import Link from "next/link";
import { createServiceClient } from "@/lib/supabase/server";
import { Card } from "./ui";

type Row = {
  quote_id: string;
  store_id: string;
  variant_id: string;
  needed: number;
  reserved: number;
  variant: { name: string; product: { name: string } | null } | null;
  quote: { code: string | null } | null;
  store: { name: string } | null;
};

/**
 * "O que comprar" (07/12/2026): pedidos solares Fechados esperando material, somado por peça (e por loja, se houver
 * mais de uma). Componente de servidor: mostre só para quem vê Energia solar ou Estoque. storeIds null = todas.
 */
export async function PurchaseNeeds({ storeIds, className = "" }: { storeIds: string[] | null; className?: string }) {
  let q = createServiceClient()
    .from("solar_quote_parts")
    .select("quote_id, store_id, variant_id, needed, reserved, variant:product_variants(name, product:products(name)), quote:solar_quotes(code), store:stores(name)")
    .eq("status", "reservado");
  if (storeIds) q = q.in("store_id", storeIds);
  const { data } = await q;
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.reserved < r.needed);
  if (!rows.length) return null;

  const multiStore = new Set(rows.map((r) => r.store_id)).size > 1;
  const parts = new Map<string, { label: string; store: string; falta: number; quotes: { id: string; code: string }[] }>();
  for (const r of rows) {
    const key = `${r.store_id}:${r.variant_id}`;
    const name = `${r.variant?.product?.name ?? "Peça"}${r.variant && r.variant.name !== "Padrão" ? ` · ${r.variant.name}` : ""}`;
    const cur = parts.get(key) ?? { label: name, store: r.store?.name ?? "", falta: 0, quotes: [] };
    cur.falta += r.needed - r.reserved;
    cur.quotes.push({ id: r.quote_id, code: r.quote?.code ?? "pedido" });
    parts.set(key, cur);
  }
  const quoteCount = new Set(rows.map((r) => r.quote_id)).size;

  return (
    <div id="comprar" className="scroll-mt-20">
      <Card className={`p-4 ring-1 ring-red/30 sm:p-5 ${className}`}>
      <h3 className="font-display text-base font-bold">
        🛒 {quoteCount} pedido(s) fechado(s) aguardando material
      </h3>
      <p className="mt-1 text-[13px] text-muted">
        Comprar para atender as vendas fechadas. Quando o material entrar no estoque, a reserva é feita sozinha, do pedido
        mais antigo para o mais novo.
      </p>
      <ul className="mt-3 divide-y divide-line-2 text-[14px]">
        {[...parts.values()]
          .sort((a, b) => b.falta - a.falta)
          .map((p) => (
            <li key={p.store + p.label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
              <span className="min-w-0">
                <b>{p.label}</b>
                {multiStore && <span className="text-xs text-muted"> · 🏬 {p.store}</span>}
                <span className="block text-xs text-muted">
                  {p.quotes.map((x, i) => (
                    <span key={x.id}>
                      {i > 0 && ", "}
                      <Link href={`/admin/solar/${x.id}`} className="hover:text-brand-700 hover:underline">{x.code}</Link>
                    </span>
                  ))}
                </span>
              </span>
              <b className="shrink-0 text-red">comprar {p.falta}</b>
            </li>
          ))}
      </ul>
    </Card>
    </div>
  );
}
