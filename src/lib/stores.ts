/**
 * Lojas da rede (multiloja). Cadastro em /admin/lojas; desenho em docs/MULTILOJA.md.
 * Arquivo puro (servidor e navegador).
 */

export type Store = {
  id: string;
  slug: string;
  name: string;
  city: string;
  state: string;
  cep: string | null;
  street: string | null;
  number: string | null;
  district: string | null;
  complement: string | null;
  whatsapp: string | null;
  phone: string | null;
  hours: string | null;
  pickup_enabled: boolean;
  cnpj: string | null;
  active: boolean;
  /** "Vende pelo site" (0042): aparece para o cliente no site */
  online: boolean;
  is_default: boolean;
  sort_order: number;
  /** posição no mapa (0050): "Usar minha localização" e mapa da página da loja; opcional */
  latitude: number | null;
  longitude: number | null;
  /** WhatsApp da área de energia solar (0054); vazio = whatsapp */
  whatsapp_solar: string | null;
  /** O que a loja atende (0061): ambos (padrão), só mobilidade ou só solar. A principal é sempre ambos. */
  segment: "ambos" | "mobilidade" | "solar";
  /** produção solar da loja (0063): irradiação da cidade (kWh/m² por dia) e geração medida (kWh por kWp por mês) */
  solar_irradiance: number | null;
  solar_yield_kwh_kwp: number | null;
  /** cabeçalho do recibo (0070): razão social e inscrição estadual; vazio = nome da loja */
  legal_name?: string | null;
  state_reg?: string | null;
};

export const STORE_COLUMNS =
  "id, slug, name, city, state, cep, street, number, district, complement, whatsapp, phone, hours, pickup_enabled, cnpj, active, online, is_default, sort_order, latitude, longitude, whatsapp_solar, segment, solar_irradiance, solar_yield_kwh_kwp, legal_name, state_reg";

const onlyDigits = (s: string | null | undefined) => String(s ?? "").replace(/\D/g, "");

/** "Av. Tiradentes, 646 — Centro — Presidente Venceslau/SP" */
export function storeAddress(s: Pick<Store, "street" | "number" | "district" | "complement" | "city" | "state">) {
  const line = [s.street, s.number].filter(Boolean).join(", ");
  return [
    [line, s.complement].filter(Boolean).join(" · "),
    s.district,
    `${s.city}/${s.state}`,
  ].filter(Boolean).join(" — ");
}

/**
 * WhatsApp como o banco guarda: só números, com o 55 do Brasil.
 * Aceita "(18) 99766-4152", "18997664152" ou "5518997664152". Inválido → null.
 */
export function normalizeWhatsapp(raw: string | null | undefined): string | null {
  const d = onlyDigits(raw);
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  return null;
}

/** "5518997664152" → "(18) 99766-4152" */
export function formatWhatsapp(stored: string | null | undefined): string {
  const d = onlyDigits(stored).replace(/^55(?=\d{10,11}$)/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return stored ?? "";
}

/** "12345678000190" → "12.345.678/0001-90" */
export function formatCnpj(stored: string | null | undefined): string {
  const d = onlyDigits(stored);
  if (d.length !== 14) return stored ?? "";
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/**
 * Lojas que atendem a área do site (0061): as de "ambos" e as da própria área. Se nenhuma atender (configuração
 * incompleta), devolve todas: o site nunca fica sem loja. Arquivo puro (testado em tests/unit/lojas-area.test.ts).
 */
export function storesForArea<T extends { segment?: string | null }>(stores: T[], area: "solar" | "mobilidade"): T[] {
  const fit = stores.filter((s) => !s.segment || s.segment === "ambos" || s.segment === area);
  return fit.length ? fit : stores;
}
