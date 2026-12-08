"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { normalizeWhatsapp } from "@/lib/stores";
import { DURATIONS, KINDS, STATUS, fromLocalInput, type AppointmentKind, type AppointmentStatus } from "@/lib/agenda";

const txt = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const go = (path: string, key: "ok" | "erro", msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`);

function refresh(id?: string) {
  revalidatePath("/admin/agenda");
  if (id) revalidatePath(`/admin/agenda/${id}`);
}

/** Lê e confere o formulário de compromisso. */
async function readForm(fd: FormData, back: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "agenda", "write")) go(back, "erro", "Seu cargo não pode organizar a agenda.");
  const scope = await getStoreScope(staff!.user_id);
  const storeId = txt(fd, "store_id", 40) || scope.current?.id || scope.stores[0]?.id || "";
  if (!canSeeStore(scope, storeId)) go(back, "erro", "Escolha uma loja que você acessa.");
  const kind = (Object.keys(KINDS) as AppointmentKind[]).find((k) => k === txt(fd, "kind"));
  if (!kind) go(back, "erro", "Escolha o tipo de compromisso.");
  const start = fromLocalInput(txt(fd, "starts_at", 20));
  if (!start) go(back, "erro", "Informe a data e a hora.");
  const hours = DURATIONS.find((h) => h === Number(txt(fd, "hours", 2))) ?? 2;
  const waRaw = txt(fd, "customer_whatsapp", 30);
  const customer_whatsapp = waRaw ? normalizeWhatsapp(waRaw) : null;
  if (waRaw && !customer_whatsapp) go(back, "erro", "WhatsApp do cliente: informe com DDD ou deixe em branco.");
  const customer_name = txt(fd, "customer_name", 120) || null;
  const city = txt(fd, "city", 80) || null;
  const title = txt(fd, "title", 160) || [KINDS[kind!].label, customer_name ?? city].filter(Boolean).join(" · ");
  const quoteId = txt(fd, "quote_id", 40) || null;
  const people = [...new Set(fd.getAll("staff").map(String).filter((s) => /^[0-9a-f-]{36}$/.test(s)))];
  const respRaw = txt(fd, "responsible_id", 40);
  const responsible_id = /^[0-9a-f-]{36}$/.test(respRaw) ? respRaw : null;
  return {
    staff: staff!,
    people,
    values: {
      kind: kind!,
      store_id: storeId,
      quote_id: quoteId,
      title,
      customer_name,
      customer_whatsapp,
      address: txt(fd, "address", 300) || null,
      city,
      starts_at: start!.toISOString(),
      ends_at: new Date(+start! + hours * 3600_000).toISOString(),
      notes: txt(fd, "notes", 4000) || null,
      responsible_id,
    },
  };
}

export async function createAppointment(fd: FormData) {
  const back = "/admin/agenda/novo";
  const { staff, people, values } = await readForm(fd, back);
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").insert({ ...values, created_by: staff.user_id }).select("id").single();
  if (error || !data) go(back, "erro", error?.message ?? "Não foi possível criar.");
  if (people.length) {
    const r = await supabase.from("appointment_staff").insert(people.map((user_id) => ({ appointment_id: data!.id, user_id })));
    if (r.error) go(`/admin/agenda/${data!.id}`, "erro", `Compromisso criado, mas a equipe não foi escalada: ${r.error.message}`);
  }
  refresh(data!.id);
  go(`/admin/agenda/${data!.id}`, "ok", people.length ? "Compromisso criado. A equipe escalada recebeu o aviso." : "Compromisso criado.");
}

export async function updateAppointment(id: string, fd: FormData) {
  const back = `/admin/agenda/${id}`;
  const { people, values } = await readForm(fd, back);
  const supabase = await createClient();
  const { error } = await supabase.from("appointments").update(values).eq("id", id);
  if (error) go(back, "erro", error.message);
  // equipe: tira quem saiu, escala quem entrou (quem entra recebe o aviso)
  const { data: cur } = await supabase.from("appointment_staff").select("user_id").eq("appointment_id", id);
  const now = new Set((cur ?? []).map((x) => x.user_id));
  const out = [...now].filter((u) => !people.includes(u));
  const add = people.filter((u) => !now.has(u));
  if (out.length) await supabase.from("appointment_staff").delete().eq("appointment_id", id).in("user_id", out);
  if (add.length) await supabase.from("appointment_staff").insert(add.map((user_id) => ({ appointment_id: id, user_id })));
  refresh(id);
  go(back, "ok", "Compromisso salvo.");
}

/** Status: quem organiza a agenda ou quem está escalado (o banco confere). */
export async function setAppointmentStatus(id: string, status: AppointmentStatus) {
  const back = `/admin/agenda/${id}`;
  if (!(status in STATUS)) go(back, "erro", "Status inválido.");
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").update({ status }).eq("id", id).select("id");
  // peças do kit (0064): concluir a instalação dá baixa; se faltar peça na prateleira, o banco recusa
  const falta = error?.message?.match(/kit_part_missing:(.+)/)?.[1];
  if (falta) go(back, "erro", `Falta peça no estoque para concluir a instalação: ${falta.trim()}. Registre a entrada em Solar → Estoque de peças.`);
  if (error || !data?.length) go(back, "erro", error?.message ?? "Você não pode alterar este compromisso.");
  refresh(id);
  go(back, "ok", `Status: ${STATUS[status].label}.`);
}

export async function saveAppointmentNotes(id: string, fd: FormData) {
  const back = `/admin/agenda/${id}`;
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").update({ notes: txt(fd, "notes", 4000) || null }).eq("id", id).select("id");
  if (error || !data?.length) go(back, "erro", error?.message ?? "Você não pode alterar este compromisso.");
  refresh(id);
  go(back, "ok", "Observações salvas.");
}
