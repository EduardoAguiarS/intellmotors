import Link from "next/link";
import { can, requirePermission } from "@/lib/auth";
import { filterSortCustomers, fmtPhone, listCustomers, listStockAlerts } from "@/lib/customers";
import { brl, fmtDate } from "@/lib/format";
import { STORE, waTo } from "@/lib/store";
import { Card, Chip, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { customerStoreIds, getStoreScope } from "@/lib/admin-store";

export const metadata = { title: "Clientes" };

type SP = { q?: string; filtro?: string; ordem?: string; aba?: string };

const date = (iso: string | null) => fmtDate(iso); // horário de Brasília sempre

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "compradores", label: "Já compraram" },
  { id: "sem-compra", label: "Ainda não compraram" },
  { id: "aguardando", label: "Com pedido aguardando" },
];
const SORTS = [
  { id: "recentes", label: "Cadastro mais recente" },
  { id: "gasto", label: "Quem mais gastou" },
  { id: "ultima", label: "Compra mais recente" },
  { id: "nome", label: "Nome (A–Z)" },
];

export default async function ClientesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const staff = await requirePermission("customers", "read");
  const sp = await searchParams;
  const aba = sp.aba === "avise-me" ? "avise-me" : "clientes";

  // multiloja (3d-3): com uma loja escolhida (ou para quem é só de algumas), só quem comprou ou abriu chamado nela
  const scope = await getStoreScope(staff.user_id);
  const ids = customerStoreIds(scope);
  const [all, alerts] = await Promise.all([listCustomers(ids), listStockAlerts(ids)]);
  const customers = all.filter((c) => !c.isStaff || c.orders > 0);
  const buyers = customers.filter((c) => c.orders > 0);
  const revenue = buyers.reduce((s, c) => s + c.spent, 0);
  const waiting = alerts.reduce((s, g) => s + g.emails.length, 0);
  const list = filterSortCustomers(all, sp);
  const exportQs = new URLSearchParams(Object.entries({ q: sp.q, filtro: sp.filtro, ordem: sp.ordem }).filter(([, v]) => v) as [string, string][]);

  return (
    <>
      <PageHeader
        title="Clientes"
        desc={
          ids && (scope.multi || !scope.canAll) ? (
            <>
              Quem comprou ou abriu chamado em <b className="text-ink">🏬 {scope.current?.name ?? "suas lojas"}</b>, quanto gastou e como falar
              com cada um.
            </>
          ) : (
            "Quem se cadastrou na loja, quanto comprou e como falar com cada um."
          )
        }
        actions={
          // permissão "Baixar a planilha de clientes" (0083)
          can(staff, "customers", "export") ? (
            <a href={`/admin/clientes/exportar${exportQs.size ? `?${exportQs}` : ""}`} className={btn("default", "sm")}>
              ⬇ Exportar planilha
            </a>
          ) : undefined
        }
      />

      {/* números rápidos (dois por linha no celular) */}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: ids ? "Clientes da loja" : "Clientes cadastrados", value: customers.length.toLocaleString("pt-BR") },
          {
            label: "Já compraram",
            value: `${buyers.length.toLocaleString("pt-BR")}${customers.length ? ` (${Math.round((buyers.length / customers.length) * 100)}%)` : ""}`,
          },
          { label: "Gasto médio por cliente", value: buyers.length ? brl(Math.round(revenue / buyers.length)) : "—" },
          { label: "Esperando produto (avise-me)", value: waiting.toLocaleString("pt-BR") },
        ].map((k) => (
          <Card key={k.label} className="p-4">
            <span className="text-xs text-muted">{k.label}</span>
            <b className="font-display mt-1 block text-[22px] font-semibold">{k.value}</b>
          </Card>
        ))}
      </div>

      {/* abas */}
      <div className="mb-4 flex gap-1.5">
        <Link href="/admin/clientes" className={btn(aba === "clientes" ? "dark" : "ghost", "sm")}>
          Clientes
        </Link>
        <Link href="/admin/clientes?aba=avise-me" className={btn(aba === "avise-me" ? "dark" : "ghost", "sm")}>
          Avise-me {waiting > 0 && <span className="ml-1 rounded-full bg-brand px-1.5 text-[11px] text-[#14161A]">{waiting}</span>}
        </Link>
      </div>

      {aba === "clientes" ? (
        <Card>
          <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
            <input name="q" defaultValue={sp.q} placeholder="Nome, e-mail, WhatsApp, CPF ou cidade…" className={`${inputCls} sm:max-w-sm`} />
            <select name="filtro" defaultValue={sp.filtro ?? "todos"} className={`${inputCls} min-w-[150px] flex-1 sm:w-auto sm:flex-none`}>
              {FILTERS.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
            <select name="ordem" defaultValue={sp.ordem ?? "recentes"} className={`${inputCls} min-w-[150px] flex-1 sm:w-auto sm:flex-none`}>
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
            <button className={btn("dark", "sm")}>Filtrar</button>
            {(sp.q || (sp.filtro && sp.filtro !== "todos") || sp.ordem) && (
              <Link href="/admin/clientes" className={btn("ghost", "sm")}>Limpar</Link>
            )}
          </form>

          {list.length === 0 ? (
            <div className="px-6 py-14 text-center text-muted">
              <div className="text-4xl">👤</div>
              <p className="mt-3 font-semibold text-ink">
                {customers.length
                  ? "Ninguém com esses filtros."
                  : ids
                    ? "Ainda ninguém comprou ou abriu chamado nesta loja."
                    : "Nenhum cliente cadastrado ainda."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="rtable w-full text-sm">
                <thead>
                  <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                    <th className="px-4 py-3 font-semibold">Cliente</th>
                    <th className="px-4 py-3 font-semibold">Contato</th>
                    <th className="px-4 py-3 font-semibold">Cidade</th>
                    <th className="px-4 py-3 text-right font-semibold">Pedidos</th>
                    <th className="px-4 py-3 text-right font-semibold">Total gasto</th>
                    <th className="px-4 py-3 font-semibold">Última compra</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {list.map((c) => (
                    <tr key={c.id} className="border-t border-line-2 align-middle">
                      <td data-main className="px-4 py-3">
                        <Link href={`/admin/clientes/${c.id}`} className="font-semibold hover:text-brand-700">
                          {c.name || <span className="font-normal text-muted">Sem nome</span>}
                        </Link>
                        <span className="block text-xs text-muted">
                          desde {date(c.createdAt)}
                          {c.provider === "google" && " · Google"}
                          {c.isStaff && " · Equipe"}
                        </span>
                      </td>
                      <td data-label="Contato" className="px-4 py-3">
                        <span className="block max-w-[220px] truncate text-[13px] max-md:ml-auto">{c.email}</span>
                        {c.whatsapp && <span className="block text-xs text-muted">{fmtPhone(c.whatsapp)}</span>}
                      </td>
                      <td data-label="Cidade" className="px-4 py-3 text-[13px]">
                        {c.city ? `${c.city}${c.state ? `/${c.state}` : ""}` : <span className="text-muted">—</span>}
                      </td>
                      <td data-label="Pedidos pagos" className="px-4 py-3 text-right">
                        {c.orders || <span className="text-muted">0</span>}
                        {c.pendingOrders > 0 && <span className="block text-xs text-amber">+{c.pendingOrders} aguardando</span>}
                      </td>
                      <td data-label="Total gasto" className="px-4 py-3 text-right font-semibold">
                        {c.spent ? brl(c.spent) : <span className="font-normal text-muted">—</span>}
                      </td>
                      <td data-label="Última compra" className="px-4 py-3 text-[13px]">{c.lastOrder ? date(c.lastOrder) : <Chip tone="neutral">Nunca comprou</Chip>}</td>
                      <td data-actions className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          {c.whatsapp && (
                            <a
                              href={waTo(c.whatsapp, `Olá, ${c.name?.split(" ")[0] ?? "tudo bem"}! Aqui é da ${STORE.name}.`)}
                              target="_blank"
                              rel="noopener"
                              className="inline-flex min-h-10 items-center rounded-full bg-[#25D366] px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-[#1DA851] lg:min-h-0 lg:px-3"
                            >
                              WhatsApp
                            </a>
                          )}
                          <Link href={`/admin/clientes/${c.id}`} className={btn("default", "sm")}>Ver</Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t border-line-2 px-4 py-3 text-xs text-muted">
                {list.length.toLocaleString("pt-BR")} de {customers.length.toLocaleString("pt-BR")} clientes · Total gasto conta só pedidos pagos.
              </p>
            </div>
          )}
        </Card>
      ) : (
        <Card>
          {alerts.length === 0 ? (
            <div className="px-6 py-14 text-center text-muted">
              <div className="text-4xl">🔔</div>
              <p className="mt-3 font-semibold text-ink">Ninguém esperando produto no momento.</p>
              <p className="mt-1 text-sm">Quando um produto esgota, a página dele mostra “Avise-me” para o cliente deixar o e-mail.</p>
            </div>
          ) : (
            <ul>
              {alerts.map((g, i) => (
                <li key={g.variantId} className={`px-5 py-4 ${i > 0 ? "border-t border-line-2" : ""}`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <b>{g.product}</b>
                      {g.variant && g.variant !== "Padrão" && <span className="text-muted"> · {g.variant}</span>}
                      <span className="block text-xs text-muted">
                        {g.emails.length} pessoa{g.emails.length > 1 ? "s" : ""} esperando · desde {date(g.emails[0]?.at ?? null)}
                      </span>
                    </div>
                    {g.available > 0 ? (
                      <Chip tone="ok">
                        Voltou: {g.available} disponíve{g.available > 1 ? "is" : "l"}
                      </Chip>
                    ) : (
                      <Chip tone="bad">Esgotado</Chip>
                    )}
                    {g.productId && (
                      <Link href={`/admin/produtos/${g.productId}`} className={btn("ghost", "sm")}>Produto</Link>
                    )}
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[13px] font-medium text-brand-700">Ver e-mails</summary>
                    <p className="mt-2 select-all break-all rounded-xl bg-bg px-3 py-2 font-mono text-[12.5px] text-ink-2">
                      {g.emails.map((e) => e.email).join(", ")}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t border-line-2 px-5 py-3 text-xs text-muted">
            💡 O aviso automático por e-mail entra junto com os e-mails da loja (depois do domínio próprio). Até lá, dá para copiar os e-mails acima.
          </p>
        </Card>
      )}
    </>
  );
}
