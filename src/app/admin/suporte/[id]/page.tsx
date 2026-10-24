import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { fmtPhone } from "@/lib/customers";
import { waTo } from "@/lib/store";
import { TICKET_STATUS, TICKET_TYPE, type TicketStatus, type TicketType } from "@/lib/support";
import { Card, Chip, Field, Flash, PageHeader, Section, btn, inputCls } from "@/components/admin/ui";
import { SubmitButton } from "@/components/admin/submit-button";
import { assignToMe, saveTicketNote, setTicketStatus } from "../actions";

export const metadata = { title: "Chamado" };

type Ticket = {
  id: string;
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
  order: { id: string; number: number; status: string } | null;
};

const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

export default async function ChamadoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; erro?: string }>;
}) {
  const staff = await requirePermission("support", "read");
  const canWrite = can(staff, "support", "write");
  const { id } = await params;
  const { ok, erro } = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase
    .from("support_tickets")
    .select("*, order:orders(id, number, status)")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const t = data as unknown as Ticket;

  const service = createServiceClient();
  const [{ data: signed }, { data: assignee }] = await Promise.all([
    t.attachments?.length ? service.storage.from("support").createSignedUrls(t.attachments, 60 * 60) : Promise.resolve({ data: [] }),
    t.assigned_to
      ? service.from("staff_users").select("display_name").eq("user_id", t.assigned_to).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const photos = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];

  const ty = TICKET_TYPE[t.type];
  const st = TICKET_STATUS[t.status];
  const first = (t.name ?? "").split(" ")[0] || "tudo bem";
  const waMsg = `Olá, ${first}! Aqui é da Intell Motors, sobre o seu chamado #${t.number} (${ty.label.toLowerCase()}).`;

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

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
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
            </Section>
          </Card>
        </div>
      </div>
    </>
  );
}
