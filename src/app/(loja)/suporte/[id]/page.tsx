import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { SLA_HOURS, TICKET_STATUS, TICKET_TYPE, friendlyDeadline, slaDeadline, type TicketStatus, type TicketType } from "@/lib/support";
import { STORE, waLink } from "@/lib/store";
import { getStoreById, storeContact } from "@/lib/site-store";
import { ChatScroll } from "@/components/chat-scroll";
import { TicketReplyForm } from "@/components/ticket-reply-form";
import { replyAsCustomer } from "../actions";

export const metadata = { title: "Seu chamado" };

type Ticket = {
  id: string;
  number: number;
  type: TicketType;
  status: TicketStatus;
  description: string;
  attachments: string[] | null;
  created_at: string | null;
  customer_unread: boolean;
  awaiting_since: string | null;
  store_id: string;
  order: { id: string; number: number } | null;
};
type Message = { id: string; author: "customer" | "staff"; author_id: string | null; body: string; attachments: string[]; created_at: string };

// horário de Brasília sempre (o servidor da Vercel roda em UTC: sem isso, a hora aparecia 3 h adiantada)
const dt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : "";
const toneCls = { warn: "bg-amber/10 text-amber", info: "bg-[#0A84FF]/10 text-[#0A84FF]", ok: "bg-green/10 text-green" };

export default async function ChamadoClientePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; erro?: string }>;
}) {
  const { id } = await params;
  const { ok, erro } = await searchParams;
  const user = await getUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(`/suporte/${id}`)}`);

  const supabase = await createClient();
  const { data } = await supabase
    .from("support_tickets")
    .select("id, number, type, status, description, attachments, created_at, customer_unread, awaiting_since, store_id, order:orders(id, number)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) notFound();
  const t = data as unknown as Ticket;
  // multiloja: o WhatsApp do chamado é o da loja do chamado
  const store = storeContact(await getStoreById(t.store_id));

  const service = createServiceClient();
  const [{ data: msgRows }, { data: staffRows }, { data: signed }] = await Promise.all([
    supabase.from("support_messages").select("id, author, author_id, body, attachments, created_at").eq("ticket_id", t.id).order("created_at"),
    service.from("staff_users").select("user_id, display_name"),
    t.attachments?.length ? service.storage.from("support").createSignedUrls(t.attachments, 60 * 60) : Promise.resolve({ data: [] }),
  ]);
  const messages = (msgRows ?? []) as Message[];
  const staffName = new Map((staffRows ?? []).map((s) => [s.user_id, s.display_name ?? "Equipe"]));
  const photos = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];
  // fotos das mensagens: links temporários (1 h), o bucket é privado
  const msgPaths = messages.flatMap((m) => m.attachments ?? []);
  const { data: msgSigned } = msgPaths.length
    ? await service.storage.from("support").createSignedUrls(msgPaths, 60 * 60)
    : { data: [] };
  // só os links válidos (arquivo apagado ou falha → a foto simplesmente não aparece)
  const photoUrl = new Map<string, string>(
    (msgSigned ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as [string, string]] : []))
  );
  // o cliente abriu: a resposta da equipe já foi vista
  if (t.customer_unread) await service.from("support_tickets").update({ customer_unread: false }).eq("id", t.id);

  const ty = TICKET_TYPE[t.type];
  const st = TICKET_STATUS[t.status];

  return (
    <div className="mx-auto max-w-[760px] px-5 pb-10 pt-8">
      <Link href="/suporte" className="text-[13px] font-medium text-muted hover:text-ink">← Seus chamados</Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[clamp(26px,4vw,34px)] font-semibold">Chamado #{t.number}</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${toneCls[st.tone]}`}>{st.label}</span>
      </div>
      <p className="mt-1 text-[14px] text-muted">
        {ty.icon} {ty.label} · aberto em {dt(t.created_at)}
        {t.order && <> · pedido #{t.order.number}</>}
      </p>

      {/* prazo de resposta (enquanto espera a equipe) */}
      {(() => {
        const d = slaDeadline(t.awaiting_since);
        if (!d) return null;
        const late = d.getTime() < Date.now();
        return (
          <p className="mt-4 flex items-center gap-2 rounded-2xl bg-green/10 px-4 py-3 text-[14px] text-[#0f5132]">
            <span className="text-[18px]">⏱</span>
            {late ? (
              <span>A equipe já está vendo seu chamado e responde em breve. Obrigado pela paciência!</span>
            ) : (
              <span>
                <b>Respondemos até {friendlyDeadline(d)}</b> (prazo de {SLA_HOURS} h). Avisamos você pelo WhatsApp.
              </span>
            )}
          </p>
        );
      })()}

      {erro && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-[14px] font-medium text-[#7a1f23]">{erro}</p>}
      {ok && <p className="mt-4 rounded-xl bg-green/10 px-4 py-3 text-[14px] font-medium text-[#0f5132]">✓ Mensagem enviada. A equipe responde por aqui.</p>}

      <div className="mt-6 rounded-[28px] bg-white p-5 sm:p-7">
        {/* rolagem própria: abre mostrando as mensagens mais recentes */}
        <ChatScroll count={messages.length}>
        <ul className="space-y-3">
          {/* mensagem que abriu o chamado */}
          <li className="flex justify-end">
            <div className="max-w-[88%] rounded-2xl rounded-br-md bg-brand-50 px-4 py-3 text-[15px] leading-relaxed text-ink">
              <span className="mb-1 block text-[11.5px] font-semibold text-brand-700">Você · {dt(t.created_at)}</span>
              <span className="whitespace-pre-line [overflow-wrap:anywhere]">{t.description}</span>
              {photos.length > 0 && (
                <span className="mt-2.5 flex flex-wrap gap-2">
                  {photos.map((src, i) => (
                    <a key={i} href={src} target="_blank" rel="noopener" className="h-16 w-16 overflow-hidden rounded-lg border border-line">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                    </a>
                  ))}
                </span>
              )}
            </div>
          </li>

          {messages.map((m) => {
            const mine = m.author === "customer";
            return (
              <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
                    mine ? "rounded-br-md bg-brand-50 text-ink" : "rounded-bl-md bg-[#14161A] text-white"
                  }`}
                >
                  <span className={`mb-1 block text-[11.5px] font-semibold ${mine ? "text-brand-700" : "text-white/60"}`}>
                    {mine ? "Você" : `${staffName.get(m.author_id ?? "") ?? "Equipe"} · ${STORE.name}`} · {dt(m.created_at)}
                  </span>
                  {m.body && <span className="whitespace-pre-line [overflow-wrap:anywhere]">{m.body}</span>}
                  {m.attachments?.length > 0 && (
                    <span className={`flex flex-wrap gap-2 ${m.body ? "mt-2.5" : "mt-0.5"}`}>
                      {m.attachments.map((p) =>
                        photoUrl.get(p) ? (
                          <a key={p} href={photoUrl.get(p)} target="_blank" rel="noopener" className="h-20 w-20 overflow-hidden rounded-lg border border-black/10">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={photoUrl.get(p)} alt="Foto" className="h-full w-full object-cover" />
                          </a>
                        ) : null
                      )}
                    </span>
                  )}
                </div>
              </li>
            );
          })}

          {messages.length === 0 && (
            <li className="py-3 text-center text-[13px] text-muted">
              A equipe ainda não respondeu. Avisamos você no sininho 🔔 do topo do site e pelo WhatsApp.
            </li>
          )}
        </ul>
        </ChatScroll>

        <div id="fim" className="mt-6 scroll-mt-24 border-t border-line-2 pt-5">
          <TicketReplyForm
            action={replyAsCustomer.bind(null, t.id)}
            userId={user.id}
            ticketId={t.id}
            placeholder="Escreva sua mensagem…"
            label={
              <span key="titulo" className="mb-1.5 block text-[14px] font-semibold">
                {t.status === "resolved" ? "Ainda precisa de ajuda? Escreva e o chamado reabre" : "Responder"}
              </span>
            }
            submitText="Enviar mensagem"
            submitClass="rounded-full bg-brand px-6 py-3 text-[15px] font-semibold text-on-brand transition hover:brightness-110 disabled:opacity-60"
            inputClass="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15"
            footer={
              <a
                href={waLink(`Olá! Sobre o meu chamado #${t.number} no site.`, store.whatsapp)}
                target="_blank"
                rel="noopener"
                className="text-[13.5px] font-medium text-[#128C7E] hover:underline"
              >
                Prefere o WhatsApp?
              </a>
            }
          />
        </div>
      </div>
    </div>
  );
}
