import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope, shortStoreName } from "@/lib/admin-store";
import { fmtWith } from "@/lib/format";
import { formatWhatsapp } from "@/lib/stores";
import { waLink } from "@/lib/store";
import { KINDS, STATUS, hourLabel, type AppointmentKind, type AppointmentStatus } from "@/lib/agenda";
import { Card, Chip, Flash, PageHeader, btn, inputCls } from "@/components/admin/ui";
import { saveAppointmentNotes, setAppointmentStatus, updateAppointment } from "../actions";
import { AppointmentForm } from "../form";
import { PersonLink } from "@/components/admin/person-link";
import { AttachmentsBlock } from "@/components/admin/attachments-block";
import { loadAttachments } from "@/lib/attachments";

export const metadata = { title: "Compromisso" };
const FLOW: AppointmentStatus[] = ["agendado", "em_andamento", "concluido", "cancelado"];

export default async function CompromissoPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; erro?: string }>;
}) {
  const me = await getStaff();
  if (!me) redirect("/admin/entrar");
  const { id } = await params;
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: a } = await supabase
    .from("appointments")
    .select("*, staff:appointment_staff(user_id), store:stores(name), quote:solar_quotes(id, code)")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();
  const scope = await getStoreScope(me.user_id);
  const staffIds = ((a as unknown as { staff: { user_id: string }[] }).staff ?? []).map((s) => s.user_id);
  const isMine = staffIds.includes(me.user_id);
  const canWrite = can(me, "agenda", "write") && canSeeStore(scope, a.store_id);
  const canStatus = canWrite || isMine;

  const { data: staffRows } = await createServiceClient().from("staff_users").select("user_id, display_name").eq("active", true).order("display_name");
  const people = (staffRows ?? []).map((s) => ({ user_id: s.user_id, name: s.display_name ?? "Equipe" }));
  const nameOf = (u: string) => people.find((p) => p.user_id === u)?.name ?? "Equipe";
  const team = staffIds.map(nameOf);
  const storeName = (a as unknown as { store: { name: string } | null }).store?.name ?? "Intell";
  const quote = (a as unknown as { quote: { id: string; code: string } | null }).quote;
  const attachments = quote ? await loadAttachments("quote", quote.id) : []; // anexos do pedido (0072/0073)
  const kind = KINDS[a.kind as AppointmentKind];
  const status = a.status as AppointmentStatus;
  const start = new Date(a.starts_at);
  const end = new Date(a.ends_at);
  const when = `${fmtWith(start, { weekday: "long", day: "2-digit", month: "2-digit" })}, das ${hourLabel(start)} às ${hourLabel(end)}`;
  const first = (a.customer_name ?? "").split(" ")[0];
  const msg =
    `Olá${first ? `, ${first}` : ""}! Aqui é da ${storeName}. ` +
    `Sua ${kind.label.toLowerCase()} está agendada para ${fmtWith(start, { weekday: "long", day: "2-digit", month: "2-digit" })}, às ${hourLabel(start)}.` +
    (team.length ? ` Equipe: ${team.join(", ")}.` : "") +
    " Qualquer dúvida, é só responder esta mensagem.";

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {kind.icon} {a.title} <Chip tone={STATUS[status].tone}>{STATUS[status].label}</Chip>
          </span>
        }
        desc={`${kind.label} · ${shortStoreName(storeName)}${a.rescheduled_count ? ` · remarcado ${a.rescheduled_count}x` : ""}`}
        actions={<Link href="/admin/agenda" className={btn("ghost", "sm")}>← Agenda</Link>}
      />
      <Flash ok={sp.ok} erro={sp.erro} />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-[17px] font-semibold first-letter:uppercase">{when}</p>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-[14px] sm:grid-cols-2">
              <div><dt className="text-muted">Cliente</dt><dd className="font-semibold">{a.customer_name ?? "—"}</dd></div>
              <div><dt className="text-muted">WhatsApp</dt><dd>{a.customer_whatsapp ? formatWhatsapp(a.customer_whatsapp) : "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-muted">Endereço</dt><dd>{[a.address, a.city].filter(Boolean).join(" · ") || "—"}</dd></div>
              <div><dt className="text-muted">Equipe</dt><dd>{team.join(", ") || "ninguém escalado"}</dd></div>
              <div><dt className="text-muted">Responsável</dt><dd>{a.responsible_id ? <PersonLink id={a.responsible_id} name={nameOf(a.responsible_id)} /> : "—"}</dd></div>
              <div><dt className="text-muted">Pedido de orçamento</dt><dd>{quote ? <Link href={`/admin/solar/${quote.id}`} className="font-semibold text-blue-700 hover:underline">{quote.code}</Link> : "—"}</dd></div>
            </dl>
            {a.customer_whatsapp && (
              <a href={waLink(msg, a.customer_whatsapp)} target="_blank" rel="noopener" className="mt-4 inline-flex rounded-full bg-[#25D366] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#1DA851]">
                Avisar o cliente no WhatsApp
              </a>
            )}
          </Card>

          {canWrite && (
            <Card className="p-5">
              <details>
                <summary className="cursor-pointer text-[15px] font-semibold">Editar compromisso (data, cliente, equipe)</summary>
                <div className="mt-3">
                  <AppointmentForm
                    action={updateAppointment.bind(null, a.id)}
                    stores={scope.stores.filter((s) => s.active)}
                    people={people}
                    submit="Salvar"
                    defaults={{ ...a, kind: a.kind as AppointmentKind, staff: staffIds }}
                  />
                </div>
              </details>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Andamento</h2>
            {(status === "agendado" || status === "em_andamento") && end.getTime() < Date.now() && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-900">
                ⏰ Já passou do horário. Atualize: concluído, em andamento, ou remarque.
              </p>
            )}
            {canStatus ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {FLOW.map((s) => (
                  <form key={s} action={setAppointmentStatus.bind(null, a.id, s)}>
                    <button disabled={s === status} className={btn(s === status ? "dark" : "default", "sm")}>{STATUS[s].label}</button>
                  </form>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[13px] text-muted">Só a equipe escalada e quem organiza a agenda mudam o andamento.</p>
            )}
            {a.completed_at && <p className="mt-2 text-[12.5px] text-muted">Concluído em {fmtWith(new Date(a.completed_at), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="text-[15px] font-semibold">Observações</h2>
            <form action={saveAppointmentNotes.bind(null, a.id)} className="mt-3">
              <textarea name="notes" rows={6} maxLength={4000} defaultValue={a.notes ?? ""} disabled={!canStatus} className={inputCls} />
              {canStatus && <button className={`${btn("dark", "sm")} mt-2`}>Salvar observações</button>}
            </form>
          </Card>
          {quote && (
            <Card className="p-5">
              <h2 className="text-[15px] font-semibold">Anexos do pedido {quote.code}</h2>
              <p className="mt-1 text-[12.5px] text-muted">Ao concluir a instalação, anexe a assinatura do cliente. Fica também no orçamento.</p>
              <AttachmentsBlock target="quote" id={quote.id} items={attachments} canEdit={canStatus} defaultKind="assinatura" />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
