import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { SLA_HOURS, SLA_WARN_HOURS, TICKET_STATUS, TICKET_TYPE, slaState, type TicketStatus, type TicketType } from "@/lib/support";
import { Card, Chip, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { getStoreScope, storeFilterIds } from "@/lib/admin-store";

export const metadata = { title: "Suporte" };

type Ticket = {
  id: string;
  number: number;
  type: TicketType;
  status: TicketStatus;
  name: string | null;
  whatsapp: string | null;
  description: string;
  attachments: string[] | null;
  assigned_to: string | null;
  created_at: string | null;
  staff_unread: boolean;
  awaiting_since: string | null;
  order: { number: number } | null;
};

const slaCls = {
  ok: "bg-green/10 text-green",
  warn: "bg-amber/15 text-[#8a5a00]",
  late: "bg-red text-white",
};

const TABS: { id: TicketStatus | "todos"; label: string }[] = [
  { id: "open", label: "Abertos" },
  { id: "in_progress", label: "Em atendimento" },
  { id: "resolved", label: "Resolvidos" },
  { id: "todos", label: "Todos" },
];

/** "há 3 h", "há 2 dias" */
function ago(iso: string | null) {
  if (!iso) return "";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 60) return `há ${Math.max(1, min)} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

export default async function SuportePage({ searchParams }: { searchParams: Promise<{ aba?: string; q?: string; ok?: string; erro?: string }> }) {
  const me = await requirePermission("support", "read");
  const { aba = "open", q = "", ok, erro } = await searchParams;
  const supabase = await createClient();
  // multiloja: só chamados das lojas da pessoa (não os que ela mesma abriu como cliente em outra loja)
  const storeIds = storeFilterIds(await getStoreScope(me.user_id));
  let ticketsQuery = supabase
    .from("support_tickets")
    .select("id, number, type, status, name, whatsapp, description, attachments, assigned_to, created_at, staff_unread, awaiting_since, order:orders(number)")
    .order("created_at", { ascending: false })
    .limit(500);
  if (storeIds) ticketsQuery = ticketsQuery.in("store_id", storeIds);

  const [{ data }, { data: staff }] = await Promise.all([
    ticketsQuery,
    createServiceClient().from("staff_users").select("user_id, display_name"),
  ]);
  const all = (data ?? []) as unknown as Ticket[];
  const staffName = new Map((staff ?? []).map((s) => [s.user_id, s.display_name ?? "Equipe"]));
  const count = (s: string) => (s === "todos" ? all.length : all.filter((t) => t.status === s).length);

  let list = aba === "todos" ? all : all.filter((t) => t.status === aba);
  if (q.trim()) {
    const t = q.trim().toLowerCase().replace(/^#/, "");
    const digits = q.replace(/\D/g, "");
    list = list.filter(
      (x) =>
        String(x.number) === t ||
        (x.name ?? "").toLowerCase().includes(t) ||
        x.description.toLowerCase().includes(t) ||
        (digits.length >= 4 && (x.whatsapp ?? "").includes(digits))
    );
  }
  // esperando resposta: o prazo mais apertado primeiro; o resto, mais recentes primeiro
  const now = Date.now();
  const sla = (x: Ticket) => slaState(x.awaiting_since, now);
  if (aba !== "resolved") {
    list = [...list].sort((a, b) => {
      const sa = sla(a), sb = sla(b);
      if (sa && sb) return sa.msLeft - sb.msLeft;
      if (sa) return -1;
      if (sb) return 1;
      return (b.created_at ?? "").localeCompare(a.created_at ?? "");
    });
  }
  const waiting = all.map(sla).filter((s): s is NonNullable<typeof s> => !!s);
  const late = waiting.filter((s) => s.level === "late").length;
  const soon = waiting.filter((s) => s.level === "warn").length;

  return (
    <>
      <PageHeader
        title="Suporte"
        desc="Chamados de manutenção, garantia e dúvidas abertos pelos clientes em /suporte."
        actions={
          <Link href="/suporte" target="_blank" className={btn("default", "sm")}>
            Ver formulário do cliente ↗
          </Link>
        }
      />
      <Flash ok={ok} erro={erro} />

      {/* prazo: o que precisa de atenção agora */}
      {(late > 0 || soon > 0) && (
        <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4 ${late ? "bg-red/10" : "bg-amber/10"}`}>
          <span className="text-[22px]">{late ? "⏰" : "⌛"}</span>
          <p className="flex-1 text-[14px]">
            {late > 0 && (
              <b className="text-[#7a1f23]">
                {late} chamado{late > 1 ? "s" : ""} com prazo vencido.{" "}
              </b>
            )}
            {soon > 0 && (
              <b className="text-[#6b4300]">
                {soon} vence{soon > 1 ? "m" : ""} nas próximas {SLA_WARN_HOURS} h.{" "}
              </b>
            )}
            <span className="text-muted">O cliente foi avisado de que responderemos em até {SLA_HOURS} h. Eles estão no topo da lista.</span>
          </p>
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link key={t.id} href={`/admin/suporte?aba=${t.id}`} className={btn(aba === t.id ? "dark" : "ghost", "sm")}>
            {t.label}
            <span className={`ml-1.5 rounded-full px-1.5 text-[11px] ${t.id === "open" && count("open") > 0 ? "bg-red text-white" : "bg-black/10"}`}>
              {count(t.id)}
            </span>
          </Link>
        ))}
      </div>

      <Card>
        <form className="flex flex-wrap gap-2 border-b border-line-2 p-4">
          <input type="hidden" name="aba" value={aba} />
          <input name="q" defaultValue={q} placeholder="Nº do chamado, nome, WhatsApp ou trecho do texto…" className={`${inputCls} min-w-0 flex-1 sm:max-w-sm`} />
          <button className={btn("dark", "sm")}>Buscar</button>
          {q && <Link href={`/admin/suporte?aba=${aba}`} className={btn("ghost", "sm")}>Limpar</Link>}
        </form>

        {list.length === 0 ? (
          <div className="px-6 py-14 text-center text-muted">
            <div className="text-4xl">🛠️</div>
            <p className="mt-3 font-semibold text-ink">{aba === "open" ? "Nenhum chamado aberto. Tudo em dia!" : "Nenhum chamado aqui."}</p>
          </div>
        ) : (
          <ul>
            {list.map((t) => {
              const ty = TICKET_TYPE[t.type];
              const st = TICKET_STATUS[t.status];
              return (
                <li key={t.id} className="border-t border-line-2 first:border-t-0">
                  <Link href={`/admin/suporte/${t.id}`} className="flex flex-wrap items-center gap-3 px-4 py-4 transition hover:bg-bg/60 active:bg-bg sm:px-5">
                    <span className="text-[24px]">{ty?.icon}</span>
                    <div className="min-w-0 flex-1 basis-[calc(100%-48px)] sm:basis-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <b className="font-mono">#{t.number}</b>
                        <span className="text-[14px] font-semibold">{t.name ?? "Cliente"}</span>
                        <span className="text-xs text-muted">{ty?.label}</span>
                        {t.order && <span className="text-xs text-muted">· pedido #{t.order.number}</span>}
                        {!!t.attachments?.length && <span className="text-xs text-muted">· 📷 {t.attachments.length}</span>}
                        {t.staff_unread && (
                          <span className="rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-[#14161A]">Nova mensagem</span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[13px] text-ink-2">{t.description}</p>
                    </div>
                    {/* no celular: prazo, status e tempo numa linha embaixo do texto */}
                    <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 pl-9 sm:block sm:w-auto sm:pl-0 sm:text-right">
                      {(() => {
                        const s = sla(t);
                        return s ? (
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-[12px] font-bold sm:mb-1 ${slaCls[s.level]}`}
                            title={`Prazo de resposta: ${SLA_HOURS} h`}
                          >
                            ⏱ {s.label}
                          </span>
                        ) : null;
                      })()}
                      <span className="sm:block">
                        <Chip tone={st.tone}>{st.label}</Chip>
                      </span>
                      <span className="text-xs text-muted sm:mt-1 sm:block">
                        {ago(t.created_at)}
                        {t.assigned_to && ` · ${staffName.get(t.assigned_to) ?? "Equipe"}`}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <p className="mt-3 text-xs text-muted">
        💡 Os chamados chegam pelo formulário em /suporte (links “Assistência técnica”, “Garantia” e “Abrir um chamado” no rodapé da loja). Na aba Abertos, quem espera há mais tempo aparece primeiro.
      </p>
    </>
  );
}
