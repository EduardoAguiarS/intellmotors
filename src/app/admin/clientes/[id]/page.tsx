import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { PAID_STATUSES, customerInStores, fmtPhone, getCustomer } from "@/lib/customers";
import { brl, fmtDate } from "@/lib/format";
import { STORE, waTo } from "@/lib/store";
import { customerStoreIds, getStoreScope, shortStoreName } from "@/lib/admin-store";
import { ORDER_STATUS } from "@/lib/orders";
import { TICKET_STATUS, TICKET_TYPE, type TicketStatus, type TicketType } from "@/lib/support";
import { Card, Chip, PageHeader, Section, btn } from "@/components/admin/ui";
import { Authorship } from "@/components/admin/authorship";

export const metadata = { title: "Cliente" };

const date = (iso: string | null | undefined) => fmtDate(iso); // horário de Brasília sempre
const fmtCpf = (c: string | null) => (c && c.length === 11 ? `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}` : c ?? "—");

type Order = {
  id: string;
  number: number;
  status: string;
  total_cents: number;
  created_at: string | null;
  delivery: string;
  store_id: string;
  items: { product_name: string; variant_name: string; quantity: number }[];
};

export default async function ClientePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePermission("customers", "read");
  const { id } = await params;
  // multiloja (3d-3): quem é só de algumas lojas só abre cliente que comprou ou abriu chamado nelas (nem colando o
  // link); pedidos, chamados e avise-me mostrados seguem a loja escolhida no seletor
  const scope = await getStoreScope(staff.user_id);
  if (!scope.canAll && !(await customerInStores(id, scope.stores.map((s) => s.id)))) notFound();
  const c = await getCustomer(id, customerStoreIds(scope));
  if (!c) notFound();
  const storeName = new Map(scope.stores.map((s) => [s.id, shortStoreName(s.name)]));
  const showStore = scope.multi && !scope.current;

  const p = c.profile as Record<string, string | null> | null;
  const orders = c.orders as unknown as Order[];
  const paid = orders.filter((o) => PAID_STATUSES.includes(o.status));
  const spent = paid.reduce((s, o) => s + o.total_cents, 0);
  const name = p?.full_name || c.user.email || "Cliente";
  const first = (p?.full_name ?? "").split(" ")[0] || "tudo bem";
  const address = p?.street
    ? `${p.street}, ${p.number ?? "s/n"}${p.complement ? ` – ${p.complement}` : ""} · ${p.district ?? ""} · ${p.city ?? ""}/${p.state ?? ""} · CEP ${p.cep ?? ""}`
    : null;

  return (
    <>
      <PageHeader
        title={name}
        desc={
          <>
            Cliente desde {date(p?.created_at ?? c.user.created_at)}
            {c.user.app_metadata?.provider === "google" && " · entrou com Google"}
            {scope.multi && scope.current && (
              <>
                {" "}· pedidos e chamados de <b className="text-ink">🏬 {scope.current.name}</b>
              </>
            )}
          </>
        }
        actions={
          <>
            {p?.whatsapp && (
              <a
                href={waTo(p.whatsapp, `Olá, ${first}! Aqui é da ${STORE.name}.`)}
                target="_blank"
                rel="noopener"
                className="rounded-full bg-[#25D366] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-[#1DA851]"
              >
                WhatsApp
              </a>
            )}
            <Link href="/admin/clientes" className={btn("default", "sm")}>← Clientes</Link>
          </>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {/* resumo */}
          {/* 3 lado a lado também no celular (cartões compactos) */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { label: "Pedidos pagos", value: String(paid.length) },
              { label: "Total gasto", value: spent ? brl(spent) : "—" },
              { label: "Última compra", value: date(paid[0]?.created_at) },
            ].map((k) => (
              <Card key={k.label} className="p-3 sm:p-4">
                <span className="text-[11px] text-muted sm:text-xs">{k.label}</span>
                <b className="font-display mt-1 block break-words text-base font-semibold sm:text-[22px]">{k.value}</b>
              </Card>
            ))}
          </div>

          {/* pedidos */}
          <Card>
            <h2 className="font-display px-5 pt-5 text-[15px] font-semibold">Pedidos</h2>
            {orders.length === 0 ? (
              <p className="px-5 pb-6 pt-2 text-sm text-muted">Nenhum pedido ainda.</p>
            ) : (
              <ul className="mt-2">
                {orders.map((o) => {
                  const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "neutral" as const };
                  return (
                    <li key={o.id} className="flex flex-wrap items-center gap-3 border-t border-line-2 px-5 py-3">
                      <Link href={`/admin/pedidos/${o.id}`} className="font-mono font-semibold hover:text-brand-700">#{o.number}</Link>
                      <span className="min-w-[10rem] flex-1 text-[13px] text-ink-2 sm:min-w-0 sm:truncate">
                        {o.items.map((i) => `${i.quantity}× ${i.product_name}${i.variant_name !== "Padrão" ? ` (${i.variant_name})` : ""}`).join(", ")}
                      </span>
                      <span className="text-xs text-muted">
                        {date(o.created_at)}
                        {showStore && ` · 🏬 ${storeName.get(o.store_id) ?? "loja"}`}
                      </span>
                      <b className="text-[13px]">{brl(o.total_cents)}</b>
                      <Chip tone={st.tone}>{st.label}</Chip>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* chamados */}
          <Card>
            <h2 className="font-display px-5 pt-5 text-[15px] font-semibold">Suporte</h2>
            {c.tickets.length === 0 ? (
              <p className="px-5 pb-6 pt-2 text-sm text-muted">Nenhum chamado aberto por este cliente.</p>
            ) : (
              <ul className="mt-2">
                {c.tickets.map((t) => {
                  const type = TICKET_TYPE[t.type as TicketType];
                  const st = TICKET_STATUS[t.status as TicketStatus];
                  return (
                    <li key={t.id} className="flex flex-wrap items-center gap-3 border-t border-line-2 px-5 py-3">
                      <Link href={`/admin/suporte/${t.id}`} className="font-mono font-semibold hover:text-brand-700">#{t.number}</Link>
                      <span className="flex-1 text-[13px]">{type?.icon} {type?.label}</span>
                      <span className="text-xs text-muted">{date(t.created_at)}</span>
                      {st && <Chip tone={st.tone}>{st.label}</Chip>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        {/* dados */}
        <Card className="p-6 xl:sticky xl:top-6">
          <Section first title="Dados">
            <dl className="mt-3 space-y-2.5 text-sm">
              <div><dt className="text-xs text-muted">E-mail</dt><dd className="break-all">{c.user.email}</dd></div>
              <div><dt className="text-xs text-muted">WhatsApp</dt><dd>{p?.whatsapp ? fmtPhone(p.whatsapp) : "—"}</dd></div>
              <div><dt className="text-xs text-muted">CPF</dt><dd>{fmtCpf(p?.cpf ?? null)}</dd></div>
              <div><dt className="text-xs text-muted">Nascimento</dt><dd>{p?.birth_date ? new Date(`${p.birth_date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</dd></div>
              <div><dt className="text-xs text-muted">Endereço</dt><dd>{address ?? "—"}</dd></div>
            </dl>
            {/* cadastro do cliente: quem mudou os dados por último (ele mesmo, pelo site, ou a equipe) */}
            <Authorship table="profiles" id={c.user.id} className="mt-4" />
          </Section>
          {c.alerts.length > 0 && (
            <Section title="Esperando produto (avise-me)">
              <ul className="mt-3 space-y-1.5 text-sm">
                {(c.alerts as unknown as { id: string; notified_at: string | null; variant: { name: string; product: { name: string } | null } | null }[]).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      {a.variant?.product?.name}
                      {a.variant?.name && a.variant.name !== "Padrão" ? ` · ${a.variant.name}` : ""}
                    </span>
                    <Chip tone={a.notified_at ? "ok" : "warn"}>{a.notified_at ? "Avisado" : "Esperando"}</Chip>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </Card>
      </div>
    </>
  );
}
