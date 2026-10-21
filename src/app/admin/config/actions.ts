"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { parseBRL } from "@/lib/format";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const PATH = "/admin/config";

function fail(msg: string): never {
  redirect(`${PATH}?erro=${encodeURIComponent(msg)}`);
}

function num(fd: FormData, key: string, label: string, min: number, max: number, integer = true) {
  const raw = String(fd.get(key) ?? "").replace("%", "").replace(",", ".").trim();
  const n = Number(raw);
  if (!raw || !Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n)))
    fail(`${label}: use ${integer ? "um número inteiro" : "um número"} entre ${min} e ${max}.`);
  return n;
}

export async function updateSettings(fd: FormData) {
  const staff = await getStaff();
  if (!staff || !can(staff, "settings", "write")) fail("Seu cargo não pode alterar as configurações.");

  const minInst = parseBRL(fd.get("min_installment"));
  if (minInst === null || Number.isNaN(minInst) || minInst < 0) fail("Parcela mínima: informe um valor em reais (ex.: 50,00).");

  const values = {
    pix_discount_pct: num(fd, "pix_discount_pct", "Desconto no Pix", 0, 50, false),
    max_installments: num(fd, "max_installments", "Parcelas máximas", 1, 24),
    interest_free_installments: num(fd, "interest_free_installments", "Sem juros até", 1, 24),
    min_installment_cents: minInst,
    pix_stacks_with_coupon: fd.get("pix_stacks_with_coupon") === "on",
    reserve_minutes: num(fd, "reserve_minutes", "Reserva de estoque", 5, 1440),
    seller_direct_hours: num(fd, "seller_direct_hours", "Prazo “combinar com o vendedor”", 1, 168),
    release_link_hours: num(fd, "release_link_hours", "Validade do link de liberação", 1, 336),
    updated_by: staff.user_id,
  };
  if (values.interest_free_installments > values.max_installments)
    fail("“Sem juros até” não pode ser maior que “Parcelas máximas”.");

  const supabase = await createClient();
  const { error } = await supabase.from("store_settings").update(values).eq("id", 1);
  if (error) fail(`Erro ao salvar: ${error.message}`);

  await createServiceClient().from("audit_log").insert({
    actor: staff.user_id,
    action: "settings.update",
    entity: "store_settings",
    entity_id: "1",
    data: values,
  });

  revalidatePath("/", "layout");
  redirect(`${PATH}?ok=${encodeURIComponent("Configurações salvas. Já valem na loja.")}`);
}
