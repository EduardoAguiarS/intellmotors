"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can, getStaff } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { normalizeWhatsapp } from "@/lib/stores";
import { parseLatLng } from "@/lib/geo";
import { createClient, createServiceClient } from "@/lib/supabase/server";

const PATH = "/admin/lojas";

function fail(msg: string, editId?: string | null): never {
  redirect(`${PATH}?${editId ? `editar=${editId}&` : ""}erro=${encodeURIComponent(msg)}#formulario`);
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const digitsOf = (s: string) => s.replace(/\D/g, "");

export async function saveStore(id: string | null, fd: FormData) {
  const staff = await getStaff();
  if (!staff || !can(staff, "stores", "write")) fail("Seu cargo não pode alterar lojas.", id);

  const name = text(fd, "name");
  const city = text(fd, "city");
  const state = text(fd, "state").toUpperCase();
  const cep = digitsOf(text(fd, "cep"));
  const whatsapp = normalizeWhatsapp(text(fd, "whatsapp"));
  const phoneDigits = digitsOf(text(fd, "phone"));
  const cnpj = digitsOf(text(fd, "cnpj"));
  // recibo (0070): razão social e inscrição estadual
  const legalName = text(fd, "legal_name").slice(0, 120);
  const stateReg = text(fd, "state_reg").replace(/[^0-9A-Za-z]/g, "").slice(0, 20);
  const active = fd.get("active") === "on";
  // "Vende pelo site" (0042): só faz sentido com a loja ativa
  const online = active && fd.get("online") === "on";
  // tipo de loja (0061): ambos, só mobilidade ou só solar
  const segRaw = text(fd, "segment");
  const segment = segRaw === "mobilidade" || segRaw === "solar" ? segRaw : "ambos";
  // produção solar da loja (0063): fora da faixa aceita fica em branco
  const dec = (k: string, min: number, max: number) => {
    const n = Number(text(fd, k).replace(",", "."));
    return text(fd, k) && Number.isFinite(n) && n >= min && n <= max ? n : null;
  };
  const solarIrradiance = dec("solar_irradiance", 2, 8);
  const solarYield = dec("solar_yield", 30, 300);

  if (!name) fail("Informe o nome da loja.", id);
  if (!city) fail("Informe a cidade.", id);
  if (!/^[A-Z]{2}$/.test(state)) fail("UF: duas letras (ex.: SP).", id);
  if (cep && cep.length !== 8) fail("O CEP precisa ter 8 números (ou deixe em branco).", id);
  if (!whatsapp) fail("WhatsApp da loja: informe com DDD, ex.: (18) 99766-4152.", id);
  const solarRaw = text(fd, "whatsapp_solar");
  const whatsapp_solar = solarRaw ? normalizeWhatsapp(solarRaw) : null;
  if (solarRaw && !whatsapp_solar) fail("WhatsApp de energia solar: informe com DDD ou deixe em branco.", id);
  if (phoneDigits && (phoneDigits.length < 10 || phoneDigits.length > 11)) fail("Telefone: informe com DDD (ou deixe em branco).", id);
  if (cnpj && cnpj.length !== 14) fail("O CNPJ precisa ter 14 números (ou deixe em branco).", id);
  const location = parseLatLng(text(fd, "location"));
  if (location === "invalid") fail("Posição no mapa: cole os dois números do Google Maps, ex.: -21.87324, -51.84391 (ou deixe em branco).", id);

  const supabase = await createClient();

  // a loja principal não pode ser desativada nem sair do site (é ela que recebe tudo o que não indica loja)
  if (id && (!active || !online || segment !== "ambos")) {
    const { data: cur } = await supabase.from("stores").select("is_default").eq("id", id).maybeSingle();
    if (cur?.is_default && !active) fail("A loja principal não pode ser desativada.", id);
    if (cur?.is_default && !online) fail("A loja principal vende sempre pelo site.", id);
    if (cur?.is_default && segment !== "ambos") fail("A loja principal atende sempre mobilidade e energia solar.", id);
  }

  const values = {
    name,
    city,
    state,
    cep: cep || null,
    street: text(fd, "street") || null,
    number: text(fd, "number") || null,
    district: text(fd, "district") || null,
    complement: text(fd, "complement") || null,
    whatsapp,
    whatsapp_solar,
    phone: phoneDigits || null,
    hours: text(fd, "hours").slice(0, 120) || null,
    cnpj: cnpj || null,
    legal_name: legalName || null,
    state_reg: stateReg || null,
    pickup_enabled: fd.get("pickup_enabled") === "on",
    active,
    online,
    segment,
    solar_irradiance: solarIrradiance,
    solar_yield_kwh_kwp: solarYield,
    latitude: location ? location.lat : null,
    longitude: location ? location.lng : null,
  };

  let savedId: string | null = id;
  if (id) {
    const { error } = await supabase.from("stores").update(values).eq("id", id);
    if (error) fail(`Erro ao salvar: ${error.message}`, id);
  } else {
    // endereço curto da loja (usado em links); se já existir, acrescenta um número
    const base = slugify(name) || "loja";
    const { data: last } = await supabase
      .from("stores")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    for (let i = 0; i < 4 && !savedId; i++) {
      const slug = i === 0 ? base : `${base}-${i + 1}`;
      const { data, error } = await supabase
        .from("stores")
        .insert({ ...values, slug, sort_order: (last?.sort_order ?? 0) + 1 })
        .select("id")
        .single();
      if (data) savedId = data.id;
      else if (error?.code !== "23505") fail(`Erro ao salvar: ${error?.message}`);
    }
    if (!savedId) fail("Não foi possível gerar um endereço único para a loja. Tente outro nome.");
  }

  await createServiceClient().from("audit_log").insert({
    actor: staff.user_id,
    action: id ? "store.update" : "store.create",
    entity: "stores",
    entity_id: savedId,
    data: values,
  });

  revalidatePath(PATH);
  revalidatePath("/", "layout");
  redirect(`${PATH}?ok=${encodeURIComponent(`Loja "${name}" salva.`)}`);
}
