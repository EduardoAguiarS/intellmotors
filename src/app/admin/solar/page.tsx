import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getStoreScope, shortStoreName, storeFilterIds } from "@/lib/admin-store";
import { brl } from "@/lib/format";
import { SOLAR_CUSTOMER_TYPES, SOLAR_STATUS, type SolarQuoteStatus } from "@/lib/solar";
import { Card, Chip, Flash, PageHeader, btn, inputCls, type Tone } from "@/components/admin/ui";
import { PurchaseNeeds } from "@/components/admin/purchase-needs";

export const metadata = { title: "Energia solar" };

const TABS: { id: SolarQuoteStatus | "todos"; label: string }[] = [
  { id: "new", label: "Novos" },
  { id: "analyzing", label: "Em análise" },
  { id: "sent", label: "Orçamento enviado" },
  { id: "won", label: "Fechados" },
  { id: "lost", label: "Não fecharam" },
  { id: "todos", label: "Todos" },
];

const tone: Record<SolarQuoteStatus, Tone> = { new: "warn", analyzing: "info", sent: "info", won: "ok", lost: "neutral" };

type Row = {
  id: string;
  number: number;
  code: string;
  created_at: string;
  status: SolarQuoteStatus;
  name: string;
  whatsapp: string;
  city: string;
  state: string | null;
  customer_type: string;
  bill_value_cents: number | null;
  bill_kwh: number | null;
  bill_path: string | null;
  handled_by: string | null;
  proposal_cents: number | null;
  closed_cents: number | null;
  closed_at: string | null;
  store: { name: string } | null;
};

/** "2026-11" no horário de Brasília */
const monthOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(d);

/** "há 3 h", "há 2 dias" */
function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `há ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

export default async function SolarListPage({ searchParams }: { searchParams: Promise<{ aba?: string; q?: string; ok?: string; erro?: string }> }) {
  const me = await requirePermission("solar", "read");
  const { aba = "new", q = "", ok, erro } = await searchParams;
  const scope = await getStoreScope(me.user_id);
  const storeIds = storeFilterIds(scope);
  const supabase = await createClient();
  let query = supabase
    .from("solar_quotes")
    .select("id, number, code, created_at, status, name, whatsapp, city, state, customer_type, bill_value_cents, bill_kwh, bill_path, handled_by, proposal_cents, closed_cents, closed_at, store:stores(name)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (storeIds) query = query.in("store_id", storeIds);
  const [{ data }, { data: staff }] = await Promise.all([query, createServiceClient().from("staff_users").select("user_id, display_name")]);

  const all = (data ?? []) as unknown as Row[];
  const staffName = new Map((staff ?? []).map((s) => [s.user_id, s.display_name ?? "Equipe"]));
  const count = (s: string) => (s === "todos" ? all.length : all.filter((x) => x.status === s).length);
  let list = aba === "todos" ? all : all.filter((x) => x.status === aba);
  if (q.trim()) {
    const t = q.trim().toLowerCase().replace(/^#/, "");
    const digits = q.replace(/\D/g, "");
    list = list.filter(
      (x) =>
        x.code.toLowerCase().includes(t) ||
        x.name.toLowerCase().includes(t) ||
        x.city.toLowerCase().includes(t) ||
        (digits.length >= 4 && (x.whatsapp ?? "").includes(digits))
    );
  }
  const typeLabel = (id: string) => SOLAR_CUSTOMER_TYPES.find((t) => t.id === id);

  // números de gestão (0062): fechado no mês (horário de Brasília) e propostas enviadas ainda em aberto
  const thisMonth = monthOf(new Date());
  const wonMonth = all.filter((x) => x.status === "won" && x.closed_at && monthOf(new Date(x.closed_at)) === thisMonth);
  const wonMonthTotal = wonMonth.reduce((n, x) => n + (x.closed_cents ?? 0), 0);
  const pipeline = all.filter((x) => x.status === "sent" && x.proposal_cents);
  const pipelineTotal = pipeline.reduce((n, x) => n + (x.proposal_cents ?? 0), 0);

  return (
    <>
      <PageHeader
        title="Energia solar"
        desc="Pedidos de orçamento (leads). A conversa e a venda acontecem no WhatsApp; aqui fica o histórico, feche ou não."
        actions={
          <>
            <Link href="/admin/solar/novo" className={btn("dark", "sm")}>+ Novo orçamento</Link>
            <Link href="/admin/solar/perguntas" className={btn("default", "sm")}>Perguntas do formulário</Link>
            <Link href="/energia-solar/orcamento" target="_blank" className={btn("ghost", "sm")}>Ver formulário do cliente ↗</Link>
          </>
        }
      />
      <Flash ok={ok} erro={erro} />
      <PurchaseNeeds storeIds={storeIds} className="mb-5" />

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Card className="p-4">
          <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Fechado neste mês</span>
          <b className="mt-1 block text-xl">{brl(wonMonthTotal)}</b>
          <span className="block text-xs text-muted">{wonMonth.length} venda(s)</span>
        </Card>
        <Card className="p-4">
          <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-muted">Em negociação</span>
          <b className="mt-1 block text-xl">{brl(pipelineTotal)}</b>
          <span className="block text-xs text-muted">{pipeline.length} proposta(s) enviada(s)</span>
        </Card>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link key={t.id} href={`/admin/solar?aba=${t.id}`} className={btn(aba === t.id ? "dark" : "ghost", "sm")}>
            {t.label}
            <span className={`ml-1.5 rounded-full px-1.5 text-[11px] ${t.id === "new" && count("new") > 0 ? "bg-red text-white" : "bg-black/10"}`}>
              {count(t.id)}
            </span>
          </Link>
        ))}
      </div>

      <Card>
        <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
          <input type="hidden" name="aba" value={aba} />
          <input name="q" defaultValue={q} placeholder="Código (SOL-…), nome, cidade ou WhatsApp…" className={`${inputCls} min-w-0 flex-1 sm:max-w-sm`} />
          <button className={btn("dark", "sm")}>Buscar</button>
        </form>

        {list.length === 0 ? (
          <p className="p-8 text-center text-[14px] text-muted">Nenhum pedido aqui.</p>
        ) : (
          <table className="rtable w-full text-[14px]">
            <thead>
              <tr className="text-left text-[12px] uppercase tracking-wide text-muted">
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Imóvel</th>
                <th className="px-4 py-3">Conta de luz</th>
                <th className="px-4 py-3">Valor</th>
                {scope.multi && <th className="px-4 py-3">Loja</th>}
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((x) => {
                const t = typeLabel(x.customer_type);
                const conta = [x.bill_value_cents ? brl(x.bill_value_cents) : null, x.bill_kwh ? `${x.bill_kwh} kWh` : null, x.bill_path ? "📄 foto" : null]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <tr key={x.id} className="relative cursor-pointer border-t border-line-2 hover:bg-bg/60">
                    <td className="px-4 py-3" data-label="Pedido">
                      {/* o link cobre a linha inteira (clicar em qualquer lugar abre o pedido) */}
                      <Link href={`/admin/solar/${x.id}`} className="font-semibold text-blue-700 after:absolute after:inset-0 after:content-[''] hover:underline">
                        {x.code}
                      </Link>
                      <span className="block text-[12px] text-muted">{ago(x.created_at)}</span>
                    </td>
                    <td className="px-4 py-3" data-label="Cliente">
                      <b className="block">{x.name}</b>
                      <span className="text-[12.5px] text-muted">
                        {x.city}
                        {x.state ? `/${x.state}` : ""}
                      </span>
                    </td>
                    <td className="px-4 py-3" data-label="Imóvel">
                      {t ? `${t.icon} ${t.label}` : x.customer_type}
                    </td>
                    <td className="px-4 py-3" data-label="Conta de luz">{conta || "—"}</td>
                    <td className="px-4 py-3" data-label="Valor">
                      {x.closed_cents != null ? (
                        <b className="text-green">{brl(x.closed_cents)}</b>
                      ) : x.proposal_cents != null ? (
                        <span>Proposta {brl(x.proposal_cents)}</span>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    {scope.multi && (
                      <td className="px-4 py-3" data-label="Loja">
                        {x.store ? shortStoreName(x.store.name) : "—"}
                      </td>
                    )}
                    <td className="px-4 py-3" data-label="Status">
                      <Chip tone={tone[x.status]}>{SOLAR_STATUS[x.status].label}</Chip>
                      {x.handled_by && <span className="mt-1 block text-[12px] text-muted">👤 {staffName.get(x.handled_by) ?? "Equipe"}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
