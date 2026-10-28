import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { brl, fmtWith } from "@/lib/format";
import { ORDER_STATUS, PAYMENT_LABEL, type PaymentMethod } from "@/lib/orders";
import { maskPhone } from "@/lib/validators";
import { Card, Chip, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";

export const metadata = { title: "Pedidos" };

const TABS = [
  { id: "todos", label: "Todos", statuses: null },
  { id: "aguardando", label: "Aguardando", statuses: ["awaiting_payment"] },
  { id: "pagos", label: "Pagos", statuses: ["paid"] },
  { id: "separacao", label: "Em separação", statuses: ["preparing"] },
  { id: "entrega", label: "Entrega / retirada", statuses: ["out_for_delivery", "ready_for_pickup"] },
  { id: "entregues", label: "Entregues", statuses: ["delivered"] },
  { id: "cancelados", label: "Cancelados", statuses: ["cancelled", "expired"] },
] as const;

type Row = {
  id: string;
  number: number;
  status: string;
  delivery: "delivery" | "pickup";
  payment_method: PaymentMethod | null;
  total_cents: number;
  delivery_fee_cents: number;
  reserved_until: string | null;
  created_at: string;
  release_token_id: string | null;
  channel: string;
  customer: { name?: string; whatsapp?: string };
  address: { city?: string; district?: string };
  area: { name: string } | null;
  store: { name: string } | null;
  items: { product_name: string; variant_name: string; quantity: number }[];
};

// horário de Brasília sempre (lib/format)
const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => fmtWith(iso, opts);

export default async function PedidosPage({ searchParams }: { searchParams: Promise<{ aba?: string; q?: string; ok?: string; erro?: string }> }) {
  const staff = await requirePermission("orders", "read");
  const { aba = "todos", q = "", ok, erro } = await searchParams;
  const tab = TABS.find((t) => t.id === aba) ?? TABS[0];
  const supabase = await createClient();
  // multiloja: loja escolhida no seletor do painel (null = todas)
  const scope = await getStoreScope(staff.user_id);
  const storeIds = storeFilterIds(scope);
  const showStore = scope.multi && !scope.current;

  let query = supabase
    .from("orders")
    .select(
      "id, number, status, delivery, payment_method, total_cents, delivery_fee_cents, reserved_until, created_at, release_token_id, channel, customer, address, area:service_areas(name), store:stores(name), items:order_items(product_name, variant_name, quantity)"
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (storeIds) query = query.in("store_id", storeIds);
  if (tab.statuses) query = query.in("status", [...tab.statuses]);
  const term = q.trim().replace(/^#/, "");
  if (/^\d+$/.test(term)) query = query.eq("number", Number(term));
  else if (term) query = query.ilike("customer->>name", `%${term.replace(/[%,()]/g, " ")}%`);

  let statusQuery = supabase.from("orders").select("status").limit(2000);
  if (storeIds) statusQuery = statusQuery.in("store_id", storeIds);
  const [{ data }, { data: statuses }] = await Promise.all([query, statusQuery]);
  const orders = (data ?? []) as unknown as Row[];
  const count = (st: readonly string[] | null) => (statuses ?? []).filter((s) => !st || st.includes(s.status)).length;

  return (
    <>
      <PageHeader
        title="Pedidos"
        desc={
          scope.multi
            ? <>Acompanhe pagamentos, separe e marque entregas · <b className="text-ink">🏬 {scope.current?.name ?? "Todas as lojas"}</b></>
            : "Acompanhe pagamentos, separe e marque entregas."
        }
        actions={can(staff, "orders", "write") && <Link href="/admin/pedidos/novo" className={btn("primary", "sm")}>+ Venda manual</Link>}
      />
      <Flash ok={ok} erro={erro} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-white p-1">
          {TABS.map((t) => {
            const n = count(t.statuses);
            return (
              <Link
                key={t.id}
                href={`/admin/pedidos?aba=${t.id}`}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-medium ${t.id === tab.id ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
              >
                {t.label}
                {t.statuses && n > 0 && <span className="ml-1 opacity-70">({n})</span>}
              </Link>
            );
          })}
        </div>
        <form className="flex w-full gap-2 sm:w-auto">
          <input type="hidden" name="aba" value={tab.id} />
          <input name="q" defaultValue={q} placeholder="Nº do pedido ou nome" className={`${inputCls} min-w-0 flex-1 sm:w-56 sm:flex-none`} />
          <button className={btn("dark", "sm")}>Buscar</button>
        </form>
      </div>

      <Card>
        {orders.length === 0 ? (
          <div className="px-6 py-16 text-center text-muted">
            <div className="text-4xl">📦</div>
            <p className="mt-3 font-semibold text-ink">Nenhum pedido aqui.</p>
          </div>
        ) : (
          <>
          {/* celular: um cartão por pedido, o cartão inteiro abre o pedido */}
          <ul className="divide-y divide-line-2 md:hidden">
            {orders.map((o) => {
              const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "neutral" as const };
              const items = o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}x ` : ""}${i.product_name}`).join(", ");
              const urgent = o.status === "awaiting_payment" && o.payment_method === "seller_direct";
              return (
                <li key={o.id}>
                  <Link href={`/admin/pedidos/${o.id}`} className={`block px-4 py-3.5 active:bg-bg ${urgent ? "bg-amber/5" : ""}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-bold">
                        #{o.number}
                        <span className="ml-2 text-xs font-normal text-muted">
                          {fmt(o.created_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </span>
                      <Chip tone={st.tone}>{st.label}</Chip>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-[14px]">{o.customer?.name ?? "—"}</span>
                      <b className="shrink-0 text-[15px]">{brl(o.total_cents)}</b>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">{items}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {showStore && o.store && <b className="font-semibold text-ink-2">🏬 {o.store.name} · </b>}
                      {o.delivery === "pickup" ? "Retirada na loja" : `Entrega · ${o.area?.name ?? o.address?.city ?? "—"}`}
                      {" · "}
                      {o.channel === "manual" ? "venda manual" : o.payment_method ? PAYMENT_LABEL[o.payment_method] : "—"}
                    </p>
                    {urgent && <p className="mt-1.5 text-[13px] font-semibold text-amber">⚠️ Confirmar pagamento com o cliente</p>}
                    {o.status === "awaiting_payment" && !urgent && o.reserved_until && (
                      <p className="mt-1 text-xs text-muted">
                        Reserva expira {fmt(o.reserved_until, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* computador: tabela */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Cliente</th>
                  <th className="px-4 py-3 font-semibold">Itens</th>
                  <th className="px-4 py-3 font-semibold">Entrega</th>
                  <th className="px-4 py-3 font-semibold">Pagamento</th>
                  <th className="px-4 py-3 font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => {
                  const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "neutral" as const };
                  const items = o.items.map((i) => `${i.quantity > 1 ? `${i.quantity}x ` : ""}${i.product_name}`).join(", ");
                  const urgent = o.status === "awaiting_payment" && o.payment_method === "seller_direct";
                  return (
                    <tr key={o.id} className={`border-t border-line-2 align-middle ${urgent ? "bg-amber/5" : ""}`}>
                      <td className="px-4 py-3">
                        <Link href={`/admin/pedidos/${o.id}`} className="font-bold hover:text-brand-700">{o.number}</Link>
                        <span className="block text-xs text-muted">{fmt(o.created_at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                        {showStore && o.store && <span className="block whitespace-nowrap text-xs font-semibold text-ink-2">🏬 {o.store.name}</span>}
                      </td>
                      <td className="px-4 py-3">
                        {o.customer?.name ?? "—"}
                        {o.customer?.whatsapp && <span className="block text-xs text-muted">{maskPhone(o.customer.whatsapp)}</span>}
                      </td>
                      <td className="max-w-[220px] px-4 py-3"><span className="line-clamp-2">{items}</span></td>
                      <td className="px-4 py-3">
                        {o.delivery === "pickup" ? "Retirada" : o.area?.name ?? o.address?.city ?? "—"}
                        <span className="block text-xs text-muted">
                          {o.delivery === "pickup" ? "na loja" : o.delivery_fee_cents ? brl(o.delivery_fee_cents) : "grátis"}
                          {o.release_token_id && " · liberada"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {o.channel === "manual" ? "Fora do site" : o.payment_method ? PAYMENT_LABEL[o.payment_method] : "—"}
                        {o.channel === "manual" && <span className="block text-xs text-muted">venda manual</span>}
                      </td>
                      <td className="px-4 py-3 font-semibold">{brl(o.total_cents)}</td>
                      <td className="px-4 py-3">
                        <Chip tone={st.tone}>{st.label}</Chip>
                        {o.status === "awaiting_payment" && o.reserved_until && (
                          <span className="mt-0.5 block text-xs text-muted">expira {fmt(o.reserved_until, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link href={`/admin/pedidos/${o.id}`} className={btn(urgent ? "primary" : "default", "sm")}>
                          {urgent ? "Confirmar" : "Abrir"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
      <p className="mt-3 flex gap-1.5 text-xs text-muted">
        <span>💡</span>Linhas em amarelo: “combinar com o vendedor” esperando você confirmar o pagamento.
      </p>
    </>
  );
}
