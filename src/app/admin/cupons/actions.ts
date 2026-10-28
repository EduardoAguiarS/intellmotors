"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { parseBRL } from "@/lib/format";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";
import { getStoreScope } from "@/lib/admin-store";

type CouponInsert = Database["public"]["Tables"]["coupons"]["Insert"];

const PATH = "/admin/cupons";

function fail(msg: string, editId?: string | null): never {
  redirect(`${PATH}?${editId ? `editar=${editId}&` : ""}erro=${encodeURIComponent(msg)}`);
}

async function guard(editId?: string | null) {
  const staff = await getStaff();
  if (!staff || !can(staff, "coupons", "write")) fail("Seu cargo não pode alterar cupons.", editId);
  return staff;
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function optionalInt(fd: FormData, k: string, label: string, editId: string | null) {
  const raw = text(fd, k);
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) fail(`${label}: use um número inteiro a partir de 1, ou deixe em branco para ilimitado.`, editId);
  return n;
}

/** "2026-12-31" → início ou fim do dia no horário de Brasília. */
function dateBR(v: string, end: boolean) {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  return `${v}T${end ? "23:59:59" : "00:00:00"}-03:00`;
}

export async function saveCoupon(id: string | null, fd: FormData) {
  const staff = await guard(id);

  const code = text(fd, "code").toUpperCase();
  if (!/^[A-Z0-9]{3,30}$/.test(code)) fail("Código: só letras e números, de 3 a 30 caracteres, sem espaço.", id);

  const kind = text(fd, "kind") === "fixed" ? "fixed" : "percent";
  let value: number;
  if (kind === "percent") {
    value = Number(text(fd, "value").replace("%", "").replace(",", "."));
    if (!Number.isInteger(value) || value < 1 || value > 100) fail("Porcentagem: use um número inteiro de 1 a 100.", id);
  } else {
    const cents = parseBRL(fd.get("value"));
    if (cents === null || Number.isNaN(cents) || cents <= 0) fail("Valor do desconto: informe em reais (ex.: 200,00).", id);
    value = cents;
  }

  // "binho" = todos os produtos com o selo Escolha do Binho (sem categoria/produto)
  const scope = (["all", "category", "product", "binho"] as const).find((s) => s === text(fd, "scope")) ?? "all";
  const category_id = scope === "category" ? text(fd, "category_id") || null : null;
  const product_id = scope === "product" ? text(fd, "product_id") || null : null;
  const variant_id = scope === "product" ? text(fd, "variant_id") || null : null;
  if (scope === "category" && !category_id) fail("Escolha a categoria do cupom.", id);
  if (scope === "product" && !product_id) fail("Escolha o produto do cupom.", id);
  if (variant_id) {
    const sb = await createClient();
    const { data: v } = await sb.from("product_variants").select("id").eq("id", variant_id).eq("product_id", product_id!).maybeSingle();
    if (!v) fail("A variação escolhida não pertence a esse produto.", id);
  }

  const min = parseBRL(fd.get("min_subtotal"));
  if (min !== null && (Number.isNaN(min) || min < 0)) fail("Pedido mínimo inválido.", id);

  const starts = dateBR(text(fd, "starts_at"), false);
  const ends = dateBR(text(fd, "ends_at"), true);
  if (starts === undefined || ends === undefined) fail("Datas inválidas.", id);
  if (starts && ends && starts > ends) fail("A data de início precisa ser antes do fim.", id);

  // multiloja (4c): em que lojas o cupom vale. O campo só aparece com mais de uma loja; sem ele, não mexe.
  // "Todas as lojas" só para quem vê a rede toda; quem vê algumas escolhe entre as dele.
  let storeChoice: { all: boolean; ids: string[] } | null = null;
  if (fd.get("store_access")) {
    const scope = await getStoreScope(staff.user_id);
    const allowed = new Set(scope.stores.map((s) => s.id));
    const all = scope.canAll && fd.get("all_stores") === "on";
    const ids = [...new Set(fd.getAll("store_ids").map(String))].filter((s) => allowed.has(s));
    if (!all && !ids.length) fail("Escolha em que loja o cupom vale (ou “Todas as lojas”).", id);
    storeChoice = { all, ids };
  }

  const values: CouponInsert = {
    code,
    description: text(fd, "description") || null,
    kind,
    value,
    scope,
    category_id,
    product_id,
    variant_id,
    min_subtotal_cents: min ?? 0,
    max_uses: optionalInt(fd, "max_uses", "Limite total de usos", id),
    max_uses_per_user: optionalInt(fd, "max_uses_per_user", "Usos por cliente", id),
    starts_at: starts ?? new Date().toISOString(),
    ends_at: ends,
    active: fd.get("active") === "on",
  };

  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("coupons").update(values).eq("id", id).select("id").single()
    : await supabase.from("coupons").insert(values).select("id").single();
  if (error || !data) fail(error?.code === "23505" ? `Já existe um cupom ${code}.` : `Erro ao salvar: ${error?.message}`, id);

  // lojas do cupom: sem nenhuma linha = vale em todas (checkout_calc, 0043)
  if (storeChoice) {
    const db = createServiceClient();
    await db.from("coupon_stores").delete().eq("coupon_id", data.id);
    if (!storeChoice.all) {
      const { error: sErr } = await db.from("coupon_stores").insert(storeChoice.ids.map((store_id) => ({ coupon_id: data.id, store_id })));
      if (sErr) fail(`Cupom salvo, mas não deu para gravar as lojas: ${sErr.message}`, data.id);
    }
  }

  await createServiceClient().from("audit_log").insert({
    actor: staff.user_id,
    action: id ? "coupon.update" : "coupon.create",
    entity: "coupons",
    entity_id: data.id,
    data: values,
  });
  revalidatePath(PATH);
  redirect(`${PATH}?ok=${encodeURIComponent(`Cupom ${code} salvo.`)}`);
}

export async function toggleCoupon(id: string, active: boolean) {
  await guard();
  const supabase = await createClient();
  const { error } = await supabase.from("coupons").update({ active }).eq("id", id);
  if (error) fail(error.message);
  revalidatePath(PATH);
  redirect(`${PATH}?ok=${encodeURIComponent(active ? "Cupom ativado." : "Cupom desativado.")}`);
}
