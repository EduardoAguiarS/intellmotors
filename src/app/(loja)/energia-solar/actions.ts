"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { normalizeWhatsapp } from "@/lib/stores";
import { getSiteStore, isSiteStoreConfirmed } from "@/lib/site-store";
import { currentOrigin } from "@/lib/origin";
import { LEGAL_VERSION } from "@/lib/legal-version";
import { brl } from "@/lib/format";
import {
  BILL_TYPES, MAX_QUOTES_PER_DAY, SOLAR_CUSTOMER_TYPES, answerText, readAnswers, readKwh, readMoneyCents,
  type SolarCustomerType, type SolarQuestion,
} from "@/lib/solar";

/** PDF da conta: até 5 MB (foto já chega reduzida pelo aparelho). */
const MAX_BILL_UPLOAD = 5 * 1024 * 1024;

export type SolarQuoteResult =
  | { ok: true; code: string; storeName: string; waText: string }
  | { ok: false; error: string };

const text = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);

/**
 * Pedido de orçamento de energia solar (ROADMAP B1). Sem login: confere tudo aqui e grava com a chave de serviço
 * (o banco não aceita gravação pelo navegador). A conta de luz vai para o arquivo PRIVADO solar-bills.
 */
export async function createSolarQuote(fd: FormData): Promise<SolarQuoteResult> {
  if (text(fd, "website")) return { ok: false, error: "Não foi possível enviar." }; // campo-isca contra robôs

  // loja confirmada (ROADMAP A3): o pedido vai para ela
  if (!(await isSiteStoreConfirmed())) return { ok: false, error: "Confirme a sua loja antes de enviar o pedido." };
  const store = await getSiteStore();
  if (!store) return { ok: false, error: "Nenhuma loja disponível agora. Tente de novo mais tarde." };

  const type = SOLAR_CUSTOMER_TYPES.find((t) => t.id === text(fd, "customer_type"))?.id as SolarCustomerType | undefined;
  if (!type) return { ok: false, error: "Escolha o tipo de imóvel." };

  const name = text(fd, "name", 120);
  if (name.length < 2) return { ok: false, error: "Informe seu nome." };
  const whatsapp = normalizeWhatsapp(text(fd, "whatsapp", 30));
  if (!whatsapp) return { ok: false, error: "Informe um WhatsApp válido com DDD, para a loja responder." };
  const city = text(fd, "city", 80);
  if (city.length < 2) return { ok: false, error: "Informe a cidade da instalação." };
  const state = text(fd, "state", 2).toUpperCase();
  if (state && !/^[A-Z]{2}$/.test(state)) return { ok: false, error: "UF: duas letras (ex.: SP)." };
  const cep = text(fd, "cep", 12).replace(/\D/g, "");
  if (cep && cep.length !== 8) return { ok: false, error: "O CEP precisa ter 8 números (ou deixe em branco)." };
  const address = text(fd, "address", 300) || null;
  const email = text(fd, "email", 200) || null;
  const message = text(fd, "message", 2000) || null;
  if (fd.get("consent") !== "on") return { ok: false, error: "Para enviar, aceite a Política de Privacidade." };

  // conta de luz: arquivo OU consumo/valor
  const file = fd.get("bill");
  const bill = file instanceof File && file.size > 0 ? file : null;
  if (bill && !BILL_TYPES.includes(bill.type)) return { ok: false, error: "A conta de luz precisa ser foto (JPG, PNG, WEBP) ou PDF." };
  if (bill && bill.size > MAX_BILL_UPLOAD) return { ok: false, error: "O arquivo da conta passa de 5 MB. Tente uma foto." };
  const kwh = readKwh(text(fd, "bill_kwh", 20));
  const valueCents = readMoneyCents(text(fd, "bill_value", 30));
  if (!bill && !kwh && !valueCents) {
    return { ok: false, error: "Envie a foto da conta de luz ou informe o consumo (kWh) ou o valor médio da conta." };
  }

  const sb = createServiceClient();

  // kit escolhido na página do produto (opcional)
  const kitId = text(fd, "product_id", 40);
  const { data: kit } = kitId ? await sb.from("products").select("id, name").eq("id", kitId).eq("active", true).maybeSingle() : { data: null };

  // perguntas do tipo de cliente (o servidor confere de novo)
  const { data: qs } = await sb
    .from("solar_questions")
    .select("id, label, help, kind, options, required, audience, sort_order, active")
    .eq("active", true);
  const raw: Record<string, string[]> = {};
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("q_") || typeof v !== "string") continue;
    (raw[k.slice(2)] ??= []).push(v);
  }
  const { answers, errors } = readAnswers((qs ?? []) as SolarQuestion[], type, raw);
  if (errors.length) return { ok: false, error: errors.join(" · ") };

  // limite de envios pelo mesmo WhatsApp
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const { count } = await sb.from("solar_quotes").select("id", { count: "exact", head: true }).eq("whatsapp", whatsapp).gte("created_at", since);
  if ((count ?? 0) >= MAX_QUOTES_PER_DAY) {
    return { ok: false, error: "Já recebemos pedidos deste WhatsApp hoje. A loja vai entrar em contato; se preferir, chame no WhatsApp." };
  }

  // arquivo privado da conta de luz
  let billPath: string | null = null;
  if (bill) {
    const ext = bill.type === "application/pdf" ? "pdf" : bill.type.split("/")[1].replace("jpeg", "jpg");
    billPath = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await sb.storage.from("solar-bills").upload(billPath, bill, { contentType: bill.type, upsert: false });
    if (upErr) {
      console.error("createSolarQuote: falha ao guardar a conta de luz", upErr);
      return { ok: false, error: "Não foi possível enviar a conta de luz agora. Tente de novo ou informe o valor da conta." };
    }
  }

  const user = await getUser();
  const { data, error } = await sb
    .from("solar_quotes")
    .insert({
      store_id: store.id,
      user_id: user?.id ?? null,
      name,
      whatsapp,
      email: email ?? user?.email ?? null,
      city,
      state: state || null,
      cep: cep || null,
      address,
      customer_type: type,
      bill_path: billPath,
      bill_kwh: kwh,
      bill_value_cents: valueCents,
      answers: answers as unknown as NonNullable<Json>,
      message,
      product_id: kit?.id ?? null,
      legal_version: LEGAL_VERSION,
    })
    .select("id, code")
    .single();
  if (error || !data) {
    console.error("createSolarQuote: falha ao gravar o pedido", error);
    if (billPath) await sb.storage.from("solar-bills").remove([billPath]);
    return { ok: false, error: "Não foi possível enviar o pedido agora. Tente de novo ou chame no WhatsApp." };
  }

  // resumo para o cliente mandar no WhatsApp da loja (sem link da foto: ela fica só no painel)
  const typeLabel = SOLAR_CUSTOMER_TYPES.find((t) => t.id === type)?.label ?? type;
  const conta = [valueCents ? `conta de ${brl(valueCents)}` : null, kwh ? `${kwh} kWh` : null, billPath ? "foto da conta enviada" : null]
    .filter(Boolean)
    .join(" · ");
  const linhas = [
    `Olá! Acabei de pedir um orçamento de energia solar pelo site (pedido ${data.code}).`,
    `Nome: ${name}`,
    `Cidade: ${city}${state ? `/${state}` : ""}`,
    `Imóvel: ${typeLabel}`,
    ...(kit ? [`Kit escolhido: ${kit.name}`] : []),
    `Conta de luz: ${conta}`,
    ...answers.slice(0, 6).map((a) => `${a.label}: ${answerText(a)}`),
    "",
    `Pedido no painel (equipe da loja): ${await currentOrigin()}/admin/solar/${data.id}`,
  ];

  revalidatePath("/admin", "layout");
  return { ok: true, code: data.code, storeName: store.name, waText: linhas.join("\n") };
}
