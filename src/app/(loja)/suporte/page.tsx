import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { waLink } from "@/lib/store";
import { getSiteContact } from "@/lib/site-store";
import { SLA_HOURS, TICKET_STATUS, TICKET_TYPE, friendlyDeadline, slaDeadline, type TicketStatus, type TicketType } from "@/lib/support";
import { SupportForm } from "@/components/store/support-form";
import { ChatIcon, WrenchIcon } from "@/components/store/icons";
import { fmtDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Suporte e assistência técnica",
  description: "Abra um chamado de manutenção, garantia ou dúvida. Assistência técnica própria em Presidente Venceslau.",
};

const toneCls = { warn: "bg-amber/10 text-amber", info: "bg-[#0A84FF]/10 text-[#0A84FF]", ok: "bg-green/10 text-green" };

export default async function SuportePage({ searchParams }: { searchParams: Promise<{ tipo?: string; pedido?: string }> }) {
  const { tipo, pedido } = await searchParams;
  const user = await getUser();
  const supabase = await createClient();
  const contact = await getSiteContact(); // loja que o site está mostrando (multiloja)

  let defaults = { name: "", whatsapp: "", email: "" };
  let orders: { id: string; label: string }[] = [];
  let tickets: {
    id: string;
    number: number;
    type: string;
    status: string;
    created_at: string | null;
    description: string;
    customer_unread: boolean;
    awaiting_since: string | null;
  }[] = [];

  if (user) {
    const [{ data: profile }, { data: myOrders }, { data: myTickets }] = await Promise.all([
      supabase.from("profiles").select("full_name, whatsapp").eq("id", user.id).maybeSingle(),
      supabase
        .from("orders")
        .select("id, number, created_at, items:order_items(product_name)")
        .eq("user_id", user.id)
        .not("status", "in", "(cancelled,expired)")
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("support_tickets")
        .select("id, number, type, status, created_at, description, customer_unread, awaiting_since")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);
    defaults = { name: profile?.full_name ?? "", whatsapp: profile?.whatsapp ?? "", email: user.email ?? "" };
    orders = ((myOrders ?? []) as unknown as { id: string; number: number; created_at: string | null; items: { product_name: string }[] }[]).map((o) => ({
      id: o.id,
      label: `#${o.number} · ${o.items.map((i) => i.product_name).join(", ").slice(0, 60)} · ${fmtDate(o.created_at, "")}`,
    }));
    tickets = myTickets ?? [];
  }

  return (
    <div className="mx-auto max-w-[880px] px-5 pb-10 pt-8">
      <div className="mb-7">
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-brand-700">
          <WrenchIcon /> Assistência técnica própria
        </span>
        <h1 className="font-display mt-2 text-[clamp(30px,4.5vw,44px)] font-semibold leading-tight">Como podemos ajudar?</h1>
        <p className="mt-2 max-w-xl text-[16px] text-muted">
          Manutenção, garantia ou dúvida: abra um chamado e acompanhe a resposta por aqui. Avisamos também pelo WhatsApp.
        </p>
        <span className="mt-3 inline-flex items-center gap-2 rounded-full bg-green/10 px-3.5 py-1.5 text-[13.5px] font-semibold text-[#0f5132]">
          ⏱ Respondemos em até {SLA_HOURS} horas
        </span>
      </div>

      {tickets.length > 0 && (
        <section className="mb-6 rounded-[28px] bg-white p-6">
          <h2 className="font-display text-[18px] font-semibold">Seus chamados</h2>
          <ul className="mt-3 divide-y divide-line-2">
            {tickets.map((t) => {
              const st = TICKET_STATUS[t.status as TicketStatus];
              const ty = TICKET_TYPE[t.type as TicketType];
              return (
                <li key={t.id}>
                  <Link href={`/suporte/${t.id}`} className="flex flex-wrap items-center gap-3 rounded-xl py-3 transition hover:bg-bg/60">
                    <span className="font-mono text-[14px] font-semibold">#{t.number}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px]">
                        {ty?.icon} {ty?.label}
                        {t.customer_unread && (
                          <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-[11px] font-bold text-[#14161A]">Nova resposta</span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-muted">{t.description}</span>
                      {(() => {
                        const d = slaDeadline(t.awaiting_since);
                        return d ? <span className="block text-xs font-medium text-[#0f5132]">⏱ Resposta até {friendlyDeadline(d)}</span> : null;
                      })()}
                    </span>
                    <span className="text-xs text-muted">{fmtDate(t.created_at, "")}</span>
                    {st && <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${toneCls[st.tone]}`}>{st.label}</span>}
                    <span className="text-[13px] text-brand-700">Ver conversa →</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <SupportForm userId={user?.id ?? null} orders={orders} defaults={defaults} defaultType={tipo} defaultOrder={pedido} />

      <a
        href={waLink("Olá! Preciso de ajuda com meu produto.", contact.whatsapp)}
        target="_blank"
        rel="noopener"
        className="mt-5 flex items-center justify-center gap-2 text-[14px] font-medium text-[#128C7E] hover:underline"
      >
        <ChatIcon /> Prefere falar direto? Chame no WhatsApp {contact.whatsappDisplay}
      </a>
    </div>
  );
}
