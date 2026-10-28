"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { parseBRL } from "@/lib/format";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { digits } from "@/lib/validators";
import { getStoreScope } from "@/lib/admin-store";

const PATH = "/admin/areas";

function fail(msg: string, editId?: string | null): never {
  redirect(`${PATH}?${editId ? `editar=${editId}&` : ""}erro=${encodeURIComponent(msg)}`);
}

export async function saveArea(id: string | null, fd: FormData) {
  const staff = await getStaff();
  if (!staff || !can(staff, "areas", "write")) fail("Seu cargo não pode alterar áreas atendidas.", id);

  const name = String(fd.get("name") ?? "").trim();
  const cep_start = digits(String(fd.get("cep_start") ?? ""));
  const cep_end = digits(String(fd.get("cep_end") ?? "")) || cep_start;
  const fee = parseBRL(fd.get("fee"));
  const freeAbove = parseBRL(fd.get("free_above"));

  if (!name) fail("Informe o nome da região.", id);
  if (cep_start.length !== 8 || cep_end.length !== 8) fail("Os CEPs precisam ter 8 números.", id);
  if (cep_start > cep_end) fail("O CEP inicial precisa ser menor ou igual ao final.", id);
  if (fee !== null && (Number.isNaN(fee) || fee < 0)) fail("Taxa de entrega inválida. Use 0 para grátis.", id);
  if (freeAbove !== null && (Number.isNaN(freeAbove) || freeAbove < 0)) fail("“Grátis acima de” inválido. Deixe em branco para não usar.", id);

  // multiloja: a área é da loja escolhida no formulário (só lojas que a pessoa pode ver)
  const scope = await getStoreScope(staff.user_id);
  const storeId = String(fd.get("store_id") ?? "");
  if (storeId && !scope.stores.some((s) => s.id === storeId)) fail("Você não tem acesso a essa loja.", id);

  const values = {
    name,
    cep_start,
    cep_end,
    delivery_fee_cents: fee ?? 0,
    free_above_cents: freeAbove,
    active: fd.get("active") === "on",
    ...(storeId ? { store_id: storeId } : {}),
  };

  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("service_areas").update(values).eq("id", id).select("id").single()
    : await supabase.from("service_areas").insert(values).select("id").single();
  if (error || !data) fail(`Erro ao salvar: ${error?.message}`, id);

  await createServiceClient().from("audit_log").insert({
    actor: staff.user_id,
    action: id ? "area.update" : "area.create",
    entity: "service_areas",
    entity_id: data.id,
    data: values,
  });

  revalidatePath(PATH);
  redirect(`${PATH}?ok=${encodeURIComponent(`Área "${name}" salva.`)}`);
}
