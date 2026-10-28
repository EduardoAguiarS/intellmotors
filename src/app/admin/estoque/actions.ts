"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";

const PATH = "/admin/estoque";

function back(kind: "ok" | "erro", msg: string, variant?: string): never {
  redirect(`${PATH}?${variant ? `variante=${variant}&` : ""}${kind}=${encodeURIComponent(msg)}`);
}

/**
 * Cargo com permissão de estoque + acesso à loja da movimentação (multiloja).
 * Usa a chave de serviço depois, então a loja é conferida aqui.
 */
async function guard(storeId: string, variantId?: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "inventory", "write")) back("erro", "Seu cargo não pode movimentar estoque.");
  const scope = await getStoreScope(staff.user_id);
  if (!storeId) back("erro", "Escolha a loja da movimentação.", variantId);
  if (!canSeeStore(scope, storeId)) back("erro", "Você não tem acesso a essa loja.", variantId);
  const store = scope.stores.find((s) => s.id === storeId);
  return { staff, storeName: store?.name ?? "loja" };
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function refresh() {
  revalidatePath(PATH);
  revalidatePath("/admin/produtos", "layout");
  revalidatePath("/", "layout");
}

/** Entrada de mercadoria (compra, devolução de fornecedor…) na loja escolhida. O saldo sobe pelo gatilho. */
export async function stockEntry(fd: FormData) {
  const variantId = text(fd, "variant_id");
  const { staff, storeName } = await guard(text(fd, "store_id"), variantId);
  const qty = Number(text(fd, "quantity"));
  if (!variantId) back("erro", "Escolha o produto / variação.");
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000) back("erro", "Quantidade: número inteiro a partir de 1.", variantId);

  const ref = text(fd, "reference");
  const obs = text(fd, "note");
  const db = createServiceClient();
  const { error } = await db.from("inventory_movements").insert({
    variant_id: variantId,
    store_id: text(fd, "store_id"),
    quantity: qty,
    reason: "entry",
    actor: staff.user_id,
    note: [ref, obs].filter(Boolean).join(" · ") || null,
  });
  if (error) back("erro", `Erro ao registrar: ${error.message}`, variantId);

  refresh();
  back("ok", `Entrada de ${qty} un. registrada em ${storeName}.`, variantId);
}

/** Ajuste por contagem NA LOJA: informa quanto tem de verdade; o sistema lança a diferença. */
export async function stockAdjust(variantId: string, fd: FormData) {
  const storeId = text(fd, "store_id");
  const { staff, storeName } = await guard(storeId, variantId);
  const count = Number(text(fd, "count"));
  const reason = text(fd, "reason");
  const obs = text(fd, "note");
  if (!Number.isInteger(count) || count < 0) back("erro", "Contagem: número inteiro, 0 ou mais.", variantId);
  if (!reason) back("erro", "Escolha o motivo do ajuste.", variantId);
  if (reason === "Outro" && !obs) back("erro", "Descreva o motivo na observação.", variantId);

  const db = createServiceClient();
  const { data: row } = await db
    .from("store_stock")
    .select("stock, reserved")
    .eq("store_id", storeId)
    .eq("variant_id", variantId)
    .maybeSingle();
  const cur = row ?? { stock: 0, reserved: 0 }; // loja ainda sem esta variação: saldo zero
  if (count < cur.reserved)
    back("erro", `Há ${cur.reserved} unidade(s) reservada(s) em ${storeName} para pedidos aguardando pagamento. A contagem não pode ser menor que isso.`, variantId);

  const diff = count - cur.stock;
  if (diff === 0) back("ok", `Contagem igual ao sistema em ${storeName}. Nada a ajustar.`, variantId);

  const { error } = await db.from("inventory_movements").insert({
    variant_id: variantId,
    store_id: storeId,
    quantity: diff,
    reason: "adjustment",
    actor: staff.user_id,
    note: [reason, obs].filter(Boolean).join(": "),
  });
  if (error) back("erro", `Erro ao ajustar: ${error.message}`, variantId);

  refresh();
  back("ok", `Ajuste em ${storeName}: ${diff > 0 ? "+" : ""}${diff} un. (de ${cur.stock} para ${count}).`, variantId);
}
