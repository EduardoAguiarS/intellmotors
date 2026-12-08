"use server";
import { ATTACH_BUCKET, ATTACH_MAX, ATTACH_TYPES } from "@/lib/attachments";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope } from "@/lib/admin-store";
import { brl, parseBRL } from "@/lib/format";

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

  // custo da entrada (opcional): valor pago por unidade + frete e impostos divididos pela quantidade (0059)
  const unitPrice = parseBRL(fd.get("unit_price"));
  const freight = parseBRL(fd.get("freight"));
  const taxes = parseBRL(fd.get("taxes"));
  if ([unitPrice, freight, taxes].some((n) => Number.isNaN(n) || (n ?? 0) < 0))
    back("erro", "Valores de custo: use números como 1.234,56.", variantId);
  if (unitPrice == null && (freight != null || taxes != null))
    back("erro", "Informe o valor pago por unidade para lançar frete e impostos.", variantId);
  const unitCost = unitPrice == null ? null : Math.round((unitPrice * qty + (freight ?? 0) + (taxes ?? 0)) / qty);

  const ref = text(fd, "reference");
  const obs = text(fd, "note");
  const db = createServiceClient();
  // NF da compra (0074): número e foto/PDF da nota, num arquivo privado
  const invoiceNo = text(fd, "invoice_number").slice(0, 60);
  const inv = fd.get("invoice");
  let invoice: { path: string; name: string; mime: string } | null = null;
  if (inv instanceof File && inv.size > 0) {
    if (!ATTACH_TYPES.includes(inv.type) || inv.type.includes("word")) back("erro", "NF: use foto (JPG, PNG, WEBP) ou PDF.", variantId);
    if (inv.size > ATTACH_MAX) back("erro", "NF: o arquivo passa de 5 MB.", variantId);
    const safe = inv.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80) || "nota";
    const path = `stock/${crypto.randomUUID()}-${safe}`;
    const { error: upErr } = await db.storage.from(ATTACH_BUCKET).upload(path, inv, { contentType: inv.type, upsert: false });
    if (upErr) back("erro", `NF: não deu para enviar (${upErr.message}).`, variantId);
    invoice = { path, name: inv.name.slice(0, 200), mime: inv.type };
  }
  const { error } = await db.from("inventory_movements").insert({
    variant_id: variantId,
    store_id: text(fd, "store_id"),
    quantity: qty,
    reason: "entry",
    actor: staff.user_id,
    unit_cost_cents: unitCost,
    note: [ref, obs].filter(Boolean).join(" · ") || null,
    invoice_number: invoiceNo || null,
    invoice_path: invoice?.path ?? null,
    invoice_name: invoice?.name ?? null,
    invoice_mime: invoice?.mime ?? null,
  });
  if (error) {
    if (invoice) await db.storage.from(ATTACH_BUCKET).remove([invoice.path]);
    back("erro", `Erro ao registrar: ${error.message}`, variantId);
  }

  refresh();
  back("ok", `Entrada de ${qty} un. registrada em ${storeName}${unitCost != null ? ` · custo ${brl(unitCost)}/un.` : ""}.`, variantId);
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

/**
 * Transferência entre lojas, na hora (multiloja fase 3 · 0045): sai da origem e entra no destino numa operação só.
 * Precisa de permissão de estoque e acesso às DUAS lojas. O que está reservado para pedidos não pode ser transferido.
 */
export async function stockTransfer(variantId: string, fd: FormData) {
  const fromId = text(fd, "from_store");
  const toId = text(fd, "to_store");
  const fail = (msg: string): never =>
    redirect(`${PATH}?transferir=${variantId}&erro=${encodeURIComponent(msg)}#formulario`);

  const { staff, storeName: fromName } = await guard(fromId, variantId);
  if (!toId) fail("Escolha a loja de destino.");
  const { storeName: toName } = await guard(toId, variantId);
  if (fromId === toId) fail("Origem e destino precisam ser lojas diferentes.");

  const qty = Number(text(fd, "quantity"));
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000) fail("Quantidade: número inteiro a partir de 1.");

  const { error } = await createServiceClient().rpc("transfer_stock", {
    p_actor: staff.user_id,
    p_variant: variantId,
    p_from: fromId,
    p_to: toId,
    p_qty: qty,
    p_note: text(fd, "note") || undefined, // sem observação: o banco usa o padrão (null)
  });
  if (error) {
    if (error.message.includes("insufficient_stock"))
      fail(`${fromName} não tem ${qty} un. disponível(is). Unidades reservadas para pedidos aguardando pagamento não podem ser transferidas.`);
    if (error.message.includes("inactive_store"))
      fail(`${toName} está desativada. Ative a loja antes de mandar estoque para ela.`);
    fail(`Erro ao transferir: ${error.message}`);
  }

  refresh();
  back("ok", `Transferência registrada: ${qty} un. de ${fromName} para ${toName}.`, variantId);
}

/**
 * Informar custo do que já está na prateleira (0060): define o custo médio por loja sem mexer no saldo.
 * Precisa da área "Custo e margem" com edição e acesso à(s) loja(s). Só os campos preenchidos são salvos.
 */
export async function stockSetCosts(fd: FormData) {
  function fail(msg: string): never {
    redirect(`${PATH}?custos=1&erro=${encodeURIComponent(msg)}#custos`);
  }
  const staff = await getStaff();
  if (!staff || !can(staff, "costs", "write")) fail("Seu cargo não pode informar custo.");
  const scope = await getStoreScope(staff.user_id);
  const target = text(fd, "store_id");
  const stores = target === "todas" ? scope.stores.map((s) => s.id) : [target];
  if (!stores.length || stores.some((id) => !id || !canSeeStore(scope, id))) fail("Você não tem acesso a essa loja.");

  const items: [string, number][] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("cost_")) continue;
    const cents = parseBRL(v);
    if (cents == null) continue;
    if (Number.isNaN(cents) || cents < 0) fail("Custo inválido: use números como 1.234,56.");
    items.push([k.slice(5), cents]);
  }
  if (!items.length) fail("Preencha o custo de pelo menos um item.");

  const db = createServiceClient();
  for (const storeId of stores) {
    for (const [variantId, cents] of items) {
      const { error } = await db.rpc("set_stock_cost", { p_actor: staff.user_id, p_store: storeId, p_variant: variantId, p_cost: cents });
      if (error) fail(`Erro ao salvar o custo: ${error.message}`);
    }
  }

  refresh();
  redirect(`${PATH}?ok=${encodeURIComponent(`Custo salvo em ${items.length} item(ns)${stores.length > 1 ? ` em ${stores.length} lojas` : ""}.`)}`);
}
