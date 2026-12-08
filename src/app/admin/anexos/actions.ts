"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { ATTACH_BUCKET, ATTACH_KINDS, ATTACH_MAX, ATTACH_TYPES } from "@/lib/attachments";

type Target = "order" | "quote";
const pageOf = (t: Target, id: string) => (t === "order" ? `/admin/pedidos/${id}` : `/admin/solar/${id}`);

/** Volta para a tela de onde veio (pedido, orçamento ou Agenda), com o aviso. */
async function back(t: Target, id: string, key: "ok" | "erro", msg: string): Promise<never> {
  let path = pageOf(t, id);
  try {
    const ref = new URL((await headers()).get("referer") ?? "");
    if (ref.pathname.startsWith("/admin/")) path = ref.pathname;
  } catch {}
  revalidatePath(path);
  redirect(`${path}?${key}=${encodeURIComponent(msg)}#anexos`);
}

/** Escalado ou responsável numa compromisso da Agenda ligado a este orçamento (anexa a assinatura pela Agenda). */
async function isCrewOf(quoteId: string, userId: string) {
  const { data } = await createServiceClient()
    .from("appointments")
    .select("responsible_id, staff:appointment_staff(user_id)")
    .eq("quote_id", quoteId);
  return ((data ?? []) as unknown as { responsible_id: string | null; staff: { user_id: string }[] }[]).some(
    (a) => a.responsible_id === userId || (a.staff ?? []).some((s) => s.user_id === userId)
  );
}

/** Quem anexa ou tira: quem edita pedidos (venda) ou energia solar (orçamento) e enxerga a venda; ou a equipe da instalação. */
async function guard(t: Target, id: string) {
  const staff = await getStaff();
  if (!staff) return back(t, id, "erro", "Entre de novo no painel.");
  if (t === "quote" && !can(staff, "solar", "write") && (await isCrewOf(id, staff.user_id))) return staff;
  if (!can(staff, t === "order" ? "orders" : "solar", "write")) return back(t, id, "erro", "Seu cargo não pode anexar arquivos aqui.");
  const supabase = await createClient();
  const { data } = await supabase.from(t === "order" ? "orders" : "solar_quotes").select("id, store_id").eq("id", id).maybeSingle();
  if (!data) return back(t, id, "erro", "Venda não encontrada.");
  if (!canSeeStore(await getStoreScope(staff.user_id), data.store_id)) return back(t, id, "erro", "Esta venda é de uma loja que você não acessa.");
  return staff;
}

/** Anexa um arquivo (foto, PDF ou Word, até 5 MB; foto já chega reduzida pelo navegador). */
export async function uploadAttachment(t: Target, id: string, fd: FormData) {
  const staff = await guard(t, id);
  const kind = String(fd.get("kind") ?? "");
  if (!ATTACH_KINDS.some((k) => k.id === kind)) return back(t, id, "erro", "Escolha o tipo do anexo.");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return back(t, id, "erro", "Escolha o arquivo.");
  if (!ATTACH_TYPES.includes(file.type)) return back(t, id, "erro", "Use foto (JPG, PNG, WEBP), PDF ou Word.");
  if (file.size > ATTACH_MAX) return back(t, id, "erro", "O arquivo passa de 5 MB.");
  const safe = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80) || "arquivo";
  const path = `${t}/${id}/${crypto.randomUUID()}-${safe}`;
  const db = createServiceClient();
  const { error: upErr } = await db.storage.from(ATTACH_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) return back(t, id, "erro", `Não deu para enviar: ${upErr.message}`);
  const { error } = await db.from("sale_attachments").insert({
    order_id: t === "order" ? id : null,
    quote_id: t === "quote" ? id : null,
    kind,
    path,
    name: file.name.slice(0, 200),
    mime: file.type,
    size_bytes: file.size,
    created_by: staff.user_id,
  });
  if (error) {
    await db.storage.from(ATTACH_BUCKET).remove([path]);
    return back(t, id, "erro", error.message);
  }
  revalidatePath(pageOf(t, id));
  return back(t, id, "ok", "Arquivo anexado.");
}

export async function deleteAttachment(t: Target, id: string, attachmentId: string) {
  await guard(t, id);
  const db = createServiceClient();
  const { data: a } = await db
    .from("sale_attachments")
    .select("path")
    .eq("id", attachmentId)
    .eq(t === "order" ? "order_id" : "quote_id", id)
    .maybeSingle();
  if (!a) return back(t, id, "erro", "Anexo não encontrado.");
  await db.storage.from(ATTACH_BUCKET).remove([a.path]);
  await db.from("sale_attachments").delete().eq("id", attachmentId);
  revalidatePath(pageOf(t, id));
  return back(t, id, "ok", "Anexo removido.");
}
