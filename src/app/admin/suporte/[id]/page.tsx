import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { fmtPhone } from "@/lib/customers";
import { STORE, siteUrl, waTo } from "@/lib/store";
import { SLA_HOURS, TICKET_STATUS, TICKET_TYPE, slaDeadline, slaState, type TicketStatus, type TicketType } from "@/lib/support";
import { Card, Chip, Field, Flash, PageHeader, Section, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { ChatScroll } from "@/components/chat-scroll";
import { TicketReplyForm } from "@/components/ticket-reply-form";
import { assignToMe, replyAsStaff, saveTicketNote, setTicketStatus } from "../actions";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { Authorship } from "@/components/admin/authorship";

export const metadata = { title: "Chamado" };

type Ticket = {
  id: string;
  store_id: string;
  number: number;
  user_id: string | null;
  type: TicketType;
  status: TicketStatus;
  name: string | null;
  whatsapp: string | null;
  email: string | null;
  description: string;
  attachments: string[] | null;
  assigned_to: string | null;
  admin_note: string | null;
  created_at: string | null;
  updated_at: string | null;
  resolved_at: string | null;
  staff_unread: boolean;
  awaiting_since: string | null;
  order: { id: string; number: number; status: string } | null;
};

type Message = { id: string; author: "customer" | "staff"; author_id: string | null; body: string; attachments: string[]; created_at: string };

// horário de Brasília sempre (o servidor da Vercel roda em UTC)
const dt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : "—";

export default async function ChamadoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; erro?: string; avisar?: string }>;
}) {
  const staff = await requirePermission("support", "read");
  const canWrite = can(staff, "support", "write");
  const { id } = await params;
  const { ok, erro, avisar } = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase
    .from("support_tickets")
    .select("*, order:orders(id, number, status)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const t = data as unknown as Ticket;
  // multiloja: no painel só chamados das lojas da pessoa (não os que ela abriu como cliente em outra loja)
  if (!canSeeStore(await getStoreScope(staff.user_id), t.store_id)) notFound();

  const service = createServiceClient();
  const [{ data: signed }, { data: assignee }, { data: msgRows }, { data: staffRows }] = await Promise.all([
    t.attachments?.length ? service.storage.from("support").createSignedUrls(t.attachments, 60 * 60) : Promise.resolve({ data: [] }),
    t.assigned_to
      ? service.from("staff_users").select("display_name").eq("user_id", t.assigned_to).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("support_messages").select("id, author, author_id, body, attachments, created_at").eq("ticket_id", t.id).order("created_at"),
    service.from("staff_users").select("user_id, display_name"),
  ]);
  const messages = (msgRows ?? []) as Message[];
  const staffName = new Map((staffRows ?? []).map((s) => [s.user_id, s.display_name ?? "Equipe"]));
  // fotos da conversa: links temporários (1 h), o bucket é privado
  const msgPaths = messages.flatMap((m) => m.attachments ?? []);
  const { data: msgSigned } = msgPaths.length
    ? await service.storage.from("support").createSignedUrls(msgPaths, 60 * 60)
    : { data: [] };
  // só os links válidos (arquivo apagado ou falha → a foto simplesmente não aparece)
  const photoUrl = new Map<string, string>(
    (msgSigned ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as [string, string]] : []))
  );
  // a equipe abriu o chamado: a novidade do cliente já foi vista
  if (t.staff_unread) await service.from("support_tickets").update({ staff_unread: false }).eq("id", t.id);

  // aviso no WhatsApp depois de responder (até existirem os e-mails da loja)
  const lastStaff = [...messages].reverse().find((m) => m.author === "staff");
  const ticketUrl = `${siteUrl()}/suporte/${t.id}`;
  const notifyMsg = t.user_id
    ? `Olá, ${(t.name ?? "").split(" ")[0] || "tudo bem"}! Respondemos o seu chamado #${t.number} na ${STORE.name}. Veja e responda por aqui: ${ticketUrl}`
    : `Olá, ${(t.name ?? "").split(" ")[0] || "tudo bem"}! Sobre o seu chamado #${t.number} na ${STORE.name}: ${lastStaff?.body ?? ""}`;
  const photos = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];

  const ty = TICKET_TYPE[t.type];
  const st = TICKET_STATUS[t.status];
  const sla = slaState(t.awaiting_since);
  const deadline = slaDeadline(t.awaiting_since);
  const first = (t.name ?? "").split(" ")[0] || "tudo bem";
  const waMsg = `Olá, ${first}! Aqui é da ${STORE.name}, sobre o seu chamado #${t.number} (${ty.label.toLowerCase()}).`;

  return (
    <>
      <PageHeader
        title={`Chamado #${t.number}`}
        desc={`${ty.icon} ${ty.label} · aberto em ${dt(t.created_at)}`}
        actions={
          <>
            <Chip tone={st.tone}>{st.label}</Chip>
            <Link href="/admin/suporte" className={btn("default", "sm")}>← Suporte</Link>
          </>
        }
      />
      <Flash ok={ok} erro={erro} />

      {/* prazo de resposta */}
      {sla && deadline && (
        <div
          className={`mb-5 flex flex-wrap items-center gap-3 rounded-2xl px-5 py-3.5 text-[14px] ${
            sla.level === "late" ? "bg-red/10 text-[#7a1f23]" : sla.level === "warn" ? "bg-amber/10 text-[#6b4300]" : "bg-green/10 text-[#0f5132]"
          }`}
        >
          <span className="text-[20px]">⏱</span>
          <span className="flex-1">
            <b>{sla.label}</b> · o cliente espera resposta até{" "}
            {deadline.toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })} (prazo de{" "}
            {SLA_HOURS} h). Responder na conversa abaixo cumpre o prazo.
          </span>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {/* aviso no WhatsApp logo depois de responder */}
          {avisar && t.whatsapp && lastStaff && (
            <Card className="border-[1.5px] border-[#25D366]/40 p-5">
              <b className="block">Resposta registrada. Avise o cliente no WhatsApp:</b>
              <p className="mt-1 text-sm text-muted">
                {t.user_id
                  ? "A mensagem leva o link da conversa, onde o cliente lê e responde."
                  : "Este cliente abriu o chamado sem conta, então não vê a conversa no site: a mensagem leva a resposta inteira."}
              </p>
              <a
                href={waTo(t.whatsapp, notifyMsg)}
                target="_blank"
                rel="noopener"
                className="mt-3 inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1DA851]"
              >
                Avisar no WhatsApp
              </a>
            </Card>
          )}

          <Card className="p-6">
            <Section first title="O que o cliente escreveu">
              <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink [overflow-wrap:anywhere]">{t.description}</p>
            </Section>
            {photos.length > 0 && (
              <Section title={`Fotos (${photos.length})`} desc="Clique para abrir em tamanho real.">
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {photos.map((src, i) => (
                    <a key={i} href={src} target="_blank" rel="noopener" className="aspect-square overflow-hidden rounded-xl border border-line bg-bg">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Foto ${i + 1}`} className="h-full w-full object-cover transition hover:scale-105" />
                    </a>
                  ))}
                </div>
              </Section>
            )}
          </Card>

          {/* CONVERSA */}
          <Card className="p-6">
            <div id="conversa" className="scroll-mt-6">
              <Section
                first
                title="Conversa com o cliente"
                desc={t.user_id ? "O cliente vê e responde em Minha conta → Suporte e garantia." : "Cliente sem conta: ele não vê a conversa no site. Use o aviso pelo WhatsApp."}
              >
                {messages.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">Nenhuma resposta ainda.</p>
                ) : (
                  <ChatScroll count={messages.length} className="mt-4">
                  <ul className="space-y-3">
                    {messages.map((m) => {
                      const mine = m.author === "staff";
                      return (
                        <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-[14.5px] leading-relaxed ${
                              mine ? "rounded-br-md bg-ink text-white" : "rounded-bl-md bg-bg text-ink"
                            }`}
                          >
                            <span className={`mb-1 block text-[11.5px] font-semibold ${mine ? "text-white/60" : "text-muted"}`}>
                              {mine ? staffName.get(m.author_id ?? "") ?? "Equipe" : t.name ?? "Cliente"} · {dt(m.created_at)}
                            </span>
                            {m.body && <span className="whitespace-pre-line [overflow-wrap:anywhere]">{m.body}</span>}
                            {m.attachments?.length > 0 && (
                              <span className={`flex flex-wrap gap-2 ${m.body ? "mt-2.5" : "mt-0.5"}`}>
                                {m.attachments.map((p) =>
                                  photoUrl.get(p) ? (
                                    <a key={p} href={photoUrl.get(p)} target="_blank" rel="noopener" className="h-20 w-20 overflow-hidden rounded-lg border border-white/20">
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
                  </ul>
                  </ChatScroll>
                )}
              </Section>
              {canWrite && (
                <div className="mt-5">
                  <TicketReplyForm
                    action={replyAsStaff.bind(null, t.id)}
                    userId={staff.user_id}
                    ticketId={t.id}
                    placeholder={`Responder ao ${(t.name ?? "cliente").split(" ")[0]}…`}
                    submitText="Enviar resposta"
                    submitClass={btn("primary", "sm")}
                    inputClass={inputCls}
                  />
                </div>
              )}
            </div>
          </Card>

          <Card className="p-6">
            <form action={saveTicketNote.bind(null, t.id)}>
              <fieldset disabled={!canWrite}>
                <Section first title="Anotação interna" desc="Só a equipe vê: diagnóstico, peça encomendada, o que foi combinado com o cliente…">
                  <Field label="">
                    <textarea name="admin_note" rows={4} defaultValue={t.admin_note ?? ""} className={inputCls} />
                  </Field>
                </Section>
                {canWrite && <SubmitButton className={`${btn("default", "sm")} mt-3`}>Salvar anotação</SubmitButton>}
              </fieldset>
            </form>
          </Card>
        </div>

        <div className="space-y-5 xl:sticky xl:top-6">
          {/* andamento */}
          {canWrite && (
            <Card className="p-6">
              <Section first title="Andamento">
                <div className="mt-3 grid gap-2">
                  {t.status !== "in_progress" && t.status !== "resolved" && (
                    <form action={setTicketStatus.bind(null, t.id, "in_progress")}>
                      <SubmitButton className={`${btn("primary")} w-full`}>Iniciar atendimento</SubmitButton>
                    </form>
                  )}
                  {t.status !== "resolved" && (
                    <form action={setTicketStatus.bind(null, t.id, "resolved")}>
                      <SubmitButton
                        className={`${btn(t.status === "in_progress" ? "primary" : "default")} w-full`}
                        confirm={{ title: `Marcar o chamado #${t.number} como resolvido?`, confirmText: "Resolvido" }}
                      >
                        Marcar como resolvido
                      </SubmitButton>
                    </form>
                  )}
                  {t.status === "resolved" && (
                    <form action={setTicketStatus.bind(null, t.id, "open")}>
                      <SubmitButton className={`${btn("default")} w-full`}>Reabrir chamado</SubmitButton>
                    </form>
                  )}
                  {t.assigned_to !== staff.user_id && t.status !== "resolved" && (
                    <form action={assignToMe.bind(null, t.id)}>
                      <SubmitButton className={`${btn("ghost", "sm")} w-full`}>Assumir este chamado</SubmitButton>
                    </form>
                  )}
                </div>
                <dl className="mt-4 space-y-1 text-xs text-muted">
                  <div>Responsável: <b className="text-ink-2">{assignee?.display_name ?? (t.assigned_to ? "Equipe" : "ninguém ainda")}</b></div>
                  {t.resolved_at && <div>Resolvido em {dt(t.resolved_at)}</div>}
                </dl>
              </Section>
            </Card>
          )}

          {/* cliente */}
          <Card className="p-6">
            <Section first title="Cliente">
              <dl className="mt-3 space-y-2.5 text-sm">
                <div>
                  <dt className="text-xs text-muted">Nome</dt>
                  <dd>
                    {t.user_id ? (
                      <Link href={`/admin/clientes/${t.user_id}`} className="font-semibold hover:text-brand-700">{t.name ?? "Cliente"} →</Link>
                    ) : (
                      <>{t.name ?? "—"} <span className="text-xs text-muted">(sem conta)</span></>
                    )}
                  </dd>
                </div>
                <div><dt className="text-xs text-muted">WhatsApp</dt><dd>{t.whatsapp ? fmtPhone(t.whatsapp) : "—"}</dd></div>
                {t.email && <div><dt className="text-xs text-muted">E-mail</dt><dd className="break-all">{t.email}</dd></div>}
                {t.order && (
                  <div>
                    <dt className="text-xs text-muted">Pedido</dt>
                    <dd><Link href={`/admin/pedidos/${t.order.id}`} className="font-mono font-semibold hover:text-brand-700">#{t.order.number} →</Link></dd>
                  </div>
                )}
              </dl>
              {t.whatsapp && (
                <a
                  href={waTo(t.whatsapp, waMsg)}
                  target="_blank"
                  rel="noopener"
                  className="mt-4 flex w-full items-center justify-center rounded-full bg-[#25D366] py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1DA851]"
                >
                  Responder no WhatsApp
                </a>
              )}
              <Authorship table="support_tickets" id={t.id} className="mt-4 border-t border-line-2 pt-3" />
            </Section>
          </Card>
        </div>
      </div>
    </>
  );
}
