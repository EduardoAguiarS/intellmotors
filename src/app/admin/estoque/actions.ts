"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { principalIfAllowed } from "@/lib/admin-store";

const PATH = "/admin/estoque";

function back(kind: "ok" | "erro", msg: string, variant?: string): never {
  redirect(`${PATH}?${variant ? `variante=${variant}&` : ""}${kind}=${encodeURIComponent(msg)}`);
}

async function guard() {
  const staff = await getStaff();
  if (!staff || !can(staff, "inventory", "write")) back("erro", "Seu cargo não pode movimentar estoque.");
  // multiloja: até a 3d-2 as movimentações vão para a loja principal
  if (!(await principalIfAllowed(staff.user_id)))
    back("erro", "Por enquanto o estoque é lançado na loja principal, e seu acesso não inclui ela.");
  return staff;
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function refresh() {
  revalidatePath(PATH);
  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/", "layout");
}

/** Entrada de mercadoria (compra, devolução de fornecedor…). Saldo físico sobe pelo trigger. */
export async function stockEntry(fd: FormData) {
  const staff = await guard();
  const variantId = text(fd, "variant_id");
  const qty = Number(text(fd, "quantity"));
  if (!variantId) back("erro", "Escolha o produto / variação.");
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000) back("erro", "Quantidade: número inteiro a partir de 1.", variantId);

  const ref = text(fd, "reference");
  const obs = text(fd, "note");
  const db = createServiceClient();
  const { error } = await db.from("inventory_movements").insert({
    variant_id: variantId,
    quantity: qty,
    reason: "entry",
    actor: staff.user_id,
    note: [ref, obs].filter(Boolean).join(" · ") || null,
  });
  if (error) back("erro", `Erro ao registrar: ${error.message}`, variantId);

  refresh();
  back("ok", `Entrada de ${qty} un. registrada.`, variantId);
}

/** Ajuste por contagem: informa quanto tem de verdade; o sistema lança a diferença. */
export async function stockAdjust(variantId: string, fd: FormData) {
  const staff = await guard();
  const count = Number(text(fd, "count"));
  const reason = text(fd, "reason");
  const obs = text(fd, "note");
  if (!Number.isInteger(count) || count < 0) back("erro", "Contagem: número inteiro, 0 ou mais.", variantId);
  if (!reason) back("erro", "Escolha o motivo do ajuste.", variantId);
  if (reason === "Outro" && !obs) back("erro", "Descreva o motivo na observação.", variantId);

  const db = createServiceClient();
  const { data: v } = await db.from("product_variants").select("stock, reserved").eq("id", variantId).maybeSingle();
  if (!v) back("erro", "Variação não encontrada.");
  if (count < v.reserved)
    back("erro", `Há ${v.reserved} unidade(s) reservada(s) em pedidos aguardando pagamento. A contagem não pode ser menor que isso.`, variantId);

  const diff = count - v.stock;
  if (diff === 0) back("ok", "Contagem igual ao sistema. Nada a ajustar.", variantId);

  const { error } = await db.from("inventory_movements").insert({
    variant_id: variantId,
    quantity: diff,
    reason: "adjustment",
    actor: staff.user_id,
    note: [reason, obs].filter(Boolean).join(": "),
  });
  if (error) back("erro", `Erro ao ajustar: ${error.message}`, variantId);

  refresh();
  back("ok", `Ajuste lançado: ${diff > 0 ? "+" : ""}${diff} un. (de ${v.stock} para ${count}).`, variantId);
}
