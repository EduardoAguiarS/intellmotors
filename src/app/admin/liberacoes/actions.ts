"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { brl, parseBRL } from "@/lib/format";
import { createServiceClient } from "@/lib/supabase/server";
import { staffCanStore } from "@/lib/admin-store";

const PATH = "/admin/liberacoes";

function back(kind: "ok" | "erro", msg: string, extra = ""): never {
  redirect(`${PATH}?${extra}${kind}=${encodeURIComponent(msg)}`);
}

async function guard(requestId: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "releases", "write")) back("erro", "Seu cargo não pode liberar ou recusar vendas.");
  // multiloja: ações com a chave de serviço conferem a loja da solicitação
  if (!(await staffCanStore(staff.user_id, "sale_release_requests", requestId)))
    back("erro", "Esta solicitação é de uma loja que você não acessa.");
  return staff;
}

export async function releaseSale(requestId: string, fd: FormData) {
  const staff = await guard(requestId);
  const fee = parseBRL(fd.get("fee"));
  if (fee === null || Number.isNaN(fee) || fee < 0) back("erro", "Informe o frete combinado (0 para grátis).");
  const note = String(fd.get("note") ?? "").trim();

  const db = createServiceClient();
  const { error } = await db.rpc("release_sale", { p_request: requestId, p_fee_cents: fee, p_note: note, p_actor: staff.user_id });
  if (error) {
    const msg = error.message.includes("request_closed") ? "Esta solicitação já foi usada ou recusada." : `Erro ao liberar: ${error.message}`;
    back("erro", msg);
  }

  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "release.approve",
    entity: "sale_release_requests",
    entity_id: requestId,
    data: { fee_cents: fee, note: note || null },
  });
  revalidatePath("/admin", "layout");
  back("ok", `Venda liberada com frete ${fee ? brl(fee) : "grátis"}. Envie o link ao cliente pelo WhatsApp.`, "aba=liberadas&");
}

export async function refuseSale(requestId: string, fd: FormData) {
  const staff = await guard(requestId);
  const note = String(fd.get("note") ?? "").trim();
  const db = createServiceClient();

  const { data, error } = await db
    .from("sale_release_requests")
    .update({ status: "refused", admin_note: note || null, decided_by: staff.user_id, decided_at: new Date().toISOString() })
    .eq("id", requestId)
    .in("status", ["pending", "released", "expired"])
    .select("id")
    .maybeSingle();
  if (error || !data) back("erro", "Não foi possível recusar (talvez já tenha sido usada).");

  // se havia link, invalida
  await db.from("sale_release_tokens").update({ expires_at: new Date().toISOString() }).eq("request_id", requestId).is("used_at", null);

  await db.from("audit_log").insert({
    actor: staff.user_id,
    action: "release.refuse",
    entity: "sale_release_requests",
    entity_id: requestId,
    data: { note: note || null },
  });
  revalidatePath("/admin", "layout");
  back("ok", "Solicitação recusada. O cliente não recebe aviso automático (o contato já foi pelo WhatsApp).");
}
