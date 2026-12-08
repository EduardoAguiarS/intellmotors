"use server";
import { sellersOf } from "@/lib/sellers";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { canSeeStore, getStoreScope, staffCanStore } from "@/lib/admin-store";
import { normalizeWhatsapp } from "@/lib/stores";
import { brl, parseBRL } from "@/lib/format";
import { effectivePrice } from "@/lib/products";
import { loadSolarMaterials } from "@/lib/solar-materials";
import { readPayment } from "@/lib/sale-payment";
import {
  BILL_TYPES, QUESTION_KINDS, SOLAR_CUSTOMER_TYPES, SOLAR_STATUS, readKwh, readMoneyCents,
  type SolarCustomerType, type SolarQuestionKind, type SolarQuoteStatus,
} from "@/lib/solar";

function back(id: string, key: "ok" | "erro", msg: string): never {
  redirect(`/admin/solar/${id}?${key}=${encodeURIComponent(msg)}`);
}

async function guard(id: string) {
  const staff = await getStaff();
  if (!staff || !can(staff, "solar", "write")) back(id, "erro", "Seu cargo não pode alterar pedidos de energia solar.");
  // multiloja: só pedidos das lojas da pessoa
  if (!(await staffCanStore(staff.user_id, "solar_quotes", id)))
    redirect(`/admin/solar?erro=${encodeURIComponent("Este pedido é de uma loja que você não acessa.")}`);
  return staff;
}

function refresh(id?: string) {
  revalidatePath("/admin", "layout");
  revalidatePath("/admin/solar");
  if (id) revalidatePath(`/admin/solar/${id}`);
}

/** Muda o status. Sair de "Novo" assume o pedido para quem clicou, se ninguém assumiu. */
export async function setSolarStatus(id: string, status: SolarQuoteStatus) {
  const staff = await guard(id);
  if (!(status in SOLAR_STATUS)) back(id, "erro", "Status inválido.");
  const supabase = await createClient();
  const { data: q } = await supabase.from("solar_quotes").select("handled_by, closed_cents").eq("id", id).maybeSingle();
  if (!q) back(id, "erro", "Pedido não encontrado.");
  // Fechado precisa do valor da venda (base do relatório de energia solar, 0062)
  if (status === "won" && q.closed_cents == null)
    back(id, "erro", "Para marcar como Fechado, informe o valor fechado em Valores da venda.");
  const { error } = await supabase
    .from("solar_quotes")
    .update({ status, ...(status !== "new" && !q.handled_by ? { handled_by: staff.user_id } : {}) })
    .eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", `Status: ${SOLAR_STATUS[status].label}.`);
}

/**
 * Valores da venda (0062): proposta, potência (kWp), valor fechado e motivo de não fechar.
 * Informar o valor fechado marca o pedido como Fechado (a data do fechamento é gravada pelo banco).
 */
export async function saveSolarDeal(id: string, fd: FormData) {
  const staff = await guard(id);
  const money = (k: string) => {
    const v = parseBRL(fd.get(k));
    if (v != null && (Number.isNaN(v) || v < 0)) back(id, "erro", "Valores: use números como 25.000,00.");
    return v;
  };
  const proposal = money("proposal_value");
  const closed = money("closed_value");
  const kwpRaw = String(fd.get("system_kwp") ?? "").trim().replace(",", ".");
  const kwp = kwpRaw ? Number(kwpRaw) : null;
  if (kwp != null && !(kwp > 0 && kwp < 1000000)) back(id, "erro", "Potência: número em kWp, ex.: 5,4.");
  const lostReason = String(fd.get("lost_reason") ?? "").trim().slice(0, 300);

  const supabase = await createClient();
  const { data: q } = await supabase.from("solar_quotes").select("status, handled_by, product_id").eq("id", id).maybeSingle();
  if (!q) back(id, "erro", "Pedido não encontrado.");
  const fechar = closed != null && q.status !== "won";
  // kit vendido (0064): trocar o kit de um pedido fechado com peças reservadas deixaria a reserva errada
  const kitChange = fd.has("product_id") ? String(fd.get("product_id") ?? "").trim() || null : undefined;
  if (kitChange !== undefined && kitChange !== q.product_id && q.status === "won") {
    const { count } = await createServiceClient()
      .from("solar_quote_parts")
      .select("quote_id", { count: "exact", head: true })
      .eq("quote_id", id)
      .in("status", ["reservado", "baixado"]);
    if (count) back(id, "erro", "Para trocar o kit de um pedido fechado, volte para Orçamento enviado (a reserva é devolvida), troque o kit e feche de novo.");
  }
  const { error } = await supabase
    .from("solar_quotes")
    .update({
      proposal_cents: proposal,
      closed_cents: closed,
      system_kwp: kwp,
      ...(kitChange !== undefined ? { product_id: kitChange } : {}),
      ...(fd.has("lost_reason") ? { lost_reason: lostReason || null } : {}),
      ...(fechar ? { status: "won" as const, ...(q.handled_by ? {} : { handled_by: staff.user_id }) } : {}),
    })
    .eq("id", id);
  if (error) back(id, "erro", error.message);
  // pedido já fechado que ganhou o kit agora: reserva as peças (fechar pelo status já reserva sozinho)
  if (kitChange && q.status === "won") await createServiceClient().rpc("solar_quote_reserve_parts", { p_quote: id });
  refresh(id);
  back(id, "ok", fechar ? "Valores salvos. Pedido marcado como Fechado." : "Valores salvos.");
}

/** Assume o pedido (o nome aparece na lista). */
export async function assignSolar(id: string) {
  const staff = await guard(id);
  const supabase = await createClient();
  const { error } = await supabase.from("solar_quotes").update({ handled_by: staff.user_id }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Pedido assumido por você.");
}

/** Anotação interna (o cliente não vê). */
export async function saveSolarNote(id: string, fd: FormData) {
  await guard(id);
  const note = String(fd.get("admin_note") ?? "").trim().slice(0, 4000);
  const supabase = await createClient();
  const { error } = await supabase.from("solar_quotes").update({ admin_note: note || null }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Anotação salva.");
}

const txt = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);

/**
 * Lead cadastrado pelo vendedor (cliente que chegou direto pelo WhatsApp). Já nasce "Em análise", atendido por quem
 * cadastrou. Conta de luz opcional. Grava com a chave de serviço depois de conferir cargo e loja.
 */
export async function createSolarQuoteByStaff(fd: FormData) {
  const fail = (m: string): never => redirect(`/admin/solar/novo?erro=${encodeURIComponent(m)}`);
  const staff = await getStaff();
  if (!staff || !can(staff, "solar", "write")) return fail("Seu cargo não pode cadastrar pedidos de energia solar.");
  const scope = await getStoreScope(staff.user_id);
  const storeId = txt(fd, "store_id", 40) || scope.current?.id || scope.stores[0]?.id;
  if (!canSeeStore(scope, storeId)) return fail("Escolha uma loja que você acessa.");
  // responsável (0066): já vem quem cadastra; dá para cadastrar para um colega da loja
  const owner = txt(fd, "handled_by", 40) || staff.user_id;
  if (!(await sellersOf(storeId!)).some((s) => s.user_id === owner)) return fail("Escolha um responsável da equipe desta loja.");

  const type = SOLAR_CUSTOMER_TYPES.find((t) => t.id === txt(fd, "customer_type"))?.id as SolarCustomerType | undefined;
  if (!type) return fail("Escolha o tipo de imóvel.");
  const name = txt(fd, "name", 120);
  if (name.length < 2) return fail("Informe o nome do cliente.");
  const whatsapp = normalizeWhatsapp(txt(fd, "whatsapp", 30));
  if (!whatsapp) return fail("WhatsApp do cliente: informe com DDD.");
  const city = txt(fd, "city", 80);
  if (city.length < 2) return fail("Informe a cidade da instalação.");
  const state = txt(fd, "state", 2).toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) return fail("UF: duas letras (ex.: SP).");

  const file = fd.get("bill");
  const bill = file instanceof File && file.size > 0 ? file : null;
  if (bill && !BILL_TYPES.includes(bill.type)) return fail("A conta de luz precisa ser foto (JPG, PNG, WEBP) ou PDF.");
  if (bill && bill.size > 5 * 1024 * 1024) return fail("O arquivo da conta passa de 5 MB.");

  const sb = createServiceClient();
  let billPath: string | null = null;
  if (bill) {
    const ext = bill.type === "application/pdf" ? "pdf" : bill.type.split("/")[1].replace("jpeg", "jpg");
    billPath = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await sb.storage.from("solar-bills").upload(billPath, bill, { contentType: bill.type, upsert: false });
    if (upErr) return fail("Não foi possível guardar a conta de luz. Tente de novo ou cadastre sem ela.");
  }

  const { data, error } = await sb
    .from("solar_quotes")
    .insert({
      source: "painel",
      created_by: staff.user_id,
      handled_by: owner,
      status: "analyzing",
      store_id: storeId!,
      name,
      whatsapp,
      city,
      state: state || null,
      address: txt(fd, "address", 300) || null,
      customer_type: type,
      bill_path: billPath,
      bill_kwh: readKwh(txt(fd, "bill_kwh", 20)),
      bill_value_cents: readMoneyCents(txt(fd, "bill_value", 30)),
      message: txt(fd, "message", 2000) || null,
    })
    .select("id")
    .single();
  if (error || !data) {
    if (billPath) await sb.storage.from("solar-bills").remove([billPath]);
    return fail(`Não foi possível cadastrar: ${error?.message ?? "erro desconhecido"}`);
  }
  refresh();
  redirect(`/admin/solar/${data.id}?ok=${encodeURIComponent("Pedido cadastrado. Ele já está em análise e atribuído a você.")}`);
}

/** Cria ou altera uma pergunta do formulário de orçamento. */
export async function saveSolarQuestion(id: string | null, fd: FormData) {
  const go = (key: "ok" | "erro", m: string): never => redirect(`/admin/solar/perguntas?${key}=${encodeURIComponent(m)}`);
  const staff = await getStaff();
  if (!staff || !can(staff, "solar", "write")) return go("erro", "Seu cargo não pode alterar as perguntas.");

  const label = txt(fd, "label", 200);
  if (label.length < 3) return go("erro", "Escreva a pergunta (pelo menos 3 letras).");
  const kind = QUESTION_KINDS.find((k) => k.id === txt(fd, "kind"))?.id as SolarQuestionKind | undefined;
  if (!kind) return go("erro", "Escolha o tipo de resposta.");
  const options = [...new Set(String(fd.get("options") ?? "").split("\n").map((s) => s.trim().slice(0, 80)).filter(Boolean))].slice(0, 20);
  if ((kind === "choice" || kind === "multi") && options.length < 2) return go("erro", `"${label}": escreva pelo menos 2 opções, uma por linha.`);
  const audience = fd.getAll("audience").map(String).filter((a): a is SolarCustomerType => SOLAR_CUSTOMER_TYPES.some((t) => t.id === a));

  const values = {
    label,
    help: txt(fd, "help", 300) || null,
    kind,
    options: kind === "choice" || kind === "multi" ? options : [],
    required: fd.get("required") === "on",
    audience,
    sort_order: Math.max(0, Math.min(9999, Number(txt(fd, "sort_order", 6)) || 0)),
    active: fd.get("active") === "on",
  };
  const supabase = await createClient();
  const { error } = id ? await supabase.from("solar_questions").update(values).eq("id", id) : await supabase.from("solar_questions").insert(values);
  if (error) return go("erro", error.message);
  revalidatePath("/admin/solar/perguntas");
  revalidatePath("/energia-solar/orcamento");
  go("ok", id ? "Pergunta salva." : "Pergunta criada.");
}

/** Troca o responsável (gestor, 0066). Depois de Fechado, só o gestor: o banco confere (solar_owner_locked). */
export async function setSolarOwner(id: string, fd: FormData) {
  const staff = await guard(id);
  if (!can(staff, "solar", "assign_seller")) back(id, "erro", "Só o gestor troca o responsável.");
  const owner = String(fd.get("handled_by") ?? "").trim();
  const supabase = await createClient();
  const { data: q } = await supabase.from("solar_quotes").select("store_id").eq("id", id).maybeSingle();
  if (!q) back(id, "erro", "Pedido não encontrado.");
  if (!(await sellersOf(q.store_id)).some((s) => s.user_id === owner)) back(id, "erro", "Escolha alguém da equipe desta loja.");
  const { error } = await supabase.from("solar_quotes").update({ handled_by: owner }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Responsável trocado.");
}

/* ---------- materiais do orçamento (0067, 07/12/2026) ---------- */

type Sb = ReturnType<typeof createServiceClient>;

async function installedParts(sb: Sb, id: string) {
  const { count } = await sb
    .from("solar_quote_parts")
    .select("variant_id", { count: "exact", head: true })
    .eq("quote_id", id)
    .eq("status", "baixado");
  return (count ?? 0) > 0;
}

/** Pedido Fechado: refaz a reserva com os materiais e o estoque de agora. */
async function refreshReserve(sb: Sb, id: string) {
  const { data } = await sb.rpc("solar_quote_refresh_parts", { p_quote: id });
  return data === "ok" ? " Reserva do estoque atualizada." : "";
}

/** Adiciona peça ou material (somando na mesma peça). Sem preço informado, usa o do cadastro. */
export async function addSolarItem(id: string, fd: FormData) {
  await guard(id);
  const variantId = String(fd.get("variant_id") ?? "").trim();
  const quantity = Number(fd.get("quantity"));
  if (!variantId) back(id, "erro", "Escolha a peça ou o material.");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) back(id, "erro", "Quantidade: número inteiro a partir de 1.");
  const typed = parseBRL(fd.get("unit_price"));
  if (typed != null && (Number.isNaN(typed) || typed < 0)) back(id, "erro", "Preço: use números como 1.250,00.");
  const sb = createServiceClient();
  if (await installedParts(sb, id)) back(id, "erro", "A instalação já foi concluída: os materiais não mudam mais.");
  const { data: v } = await sb.from("product_variants").select("price_cents, promo_price_cents").eq("id", variantId).maybeSingle();
  if (!v) back(id, "erro", "Material não encontrado.");
  const { data: cur } = await sb.from("solar_quote_items").select("quantity").eq("quote_id", id).eq("variant_id", variantId).maybeSingle();
  const { error } = await sb.from("solar_quote_items").upsert({
    quote_id: id,
    variant_id: variantId,
    quantity: (cur?.quantity ?? 0) + quantity,
    unit_price_cents: typed ?? effectivePrice(v),
  });
  if (error) back(id, "erro", error.message);
  const extra = await refreshReserve(sb, id);
  refresh(id);
  back(id, "ok", `Material adicionado.${extra}`);
}

export async function removeSolarItem(id: string, variantId: string) {
  await guard(id);
  const sb = createServiceClient();
  if (await installedParts(sb, id)) back(id, "erro", "A instalação já foi concluída: os materiais não mudam mais.");
  const { error } = await sb.from("solar_quote_items").delete().eq("quote_id", id).eq("variant_id", variantId);
  if (error) back(id, "erro", error.message);
  const extra = await refreshReserve(sb, id);
  refresh(id);
  back(id, "ok", `Material retirado.${extra}`);
}

/** "Verificar estoque e reservar": refaz a reserva do pedido Fechado (ex.: chegou o material que faltava). */
export async function refreshSolarParts(id: string) {
  await guard(id);
  const { data, error } = await createServiceClient().rpc("solar_quote_refresh_parts", { p_quote: id });
  if (error) back(id, "erro", error.message);
  refresh(id);
  if (data === "not_won") back(id, "erro", "Só pedidos Fechados reservam estoque.");
  if (data === "installed") back(id, "erro", "A instalação já deu baixa nas peças.");
  back(id, "ok", "Estoque verificado: reservado o que havia disponível.");
}

/** Preenche a proposta com o valor dos materiais (kit + avulsos). A mão de obra a pessoa soma depois. */
export async function applySuggestedProposal(id: string) {
  await guard(id);
  const supabase = await createClient();
  const { data: q } = await supabase.from("solar_quotes").select("store_id, product_id").eq("id", id).maybeSingle();
  if (!q) back(id, "erro", "Pedido não encontrado.");
  const { suggestedCents } = await loadSolarMaterials(id, q.store_id, q.product_id);
  const { error } = await supabase.from("solar_quotes").update({ proposal_cents: suggestedCents }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", `Proposta preenchida com os materiais: ${brl(suggestedCents)}. Some a mão de obra antes de enviar.`);
}

/** Forma de pagamento do orçamento Fechado (0070, 07/12/2026): sai no recibo. */
export async function setSolarPayment(id: string, fd: FormData) {
  await guard(id);
  const p = readPayment(String(fd.get("paid_with") ?? ""), String(fd.get("installments") ?? ""));
  if ("error" in p) back(id, "erro", p.error);
  const supabase = await createClient();
  const { error } = await supabase.from("solar_quotes").update({ paid_with: p.paidWith, paid_installments: p.installments }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", "Forma de pagamento salva.");
}

/** Número da nota fiscal do orçamento Fechado (0074): sai no recibo. Vazio apaga. */
export async function setSolarInvoice(id: string, fd: FormData) {
  await guard(id);
  const n = String(fd.get("invoice_number") ?? "").trim().slice(0, 60);
  const supabase = await createClient();
  const { error } = await supabase.from("solar_quotes").update({ invoice_number: n || null }).eq("id", id);
  if (error) back(id, "erro", error.message);
  refresh(id);
  back(id, "ok", n ? `Nota fiscal nº ${n} registrada.` : "Número da nota apagado.");
}
