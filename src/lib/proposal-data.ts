/**
 * Proposta comercial do orçamento solar (08/12/2026): dados da loja e do cliente, kit e materiais, produção e
 * economia estimadas, investimento e condições. Mesma página para a equipe (/proposta/solar/{id}) e para o cliente
 * (/proposta/{código}, pelo link do WhatsApp ou pelo QR). Só servidor (chave de serviço): quem chama confere o acesso.
 */
import QRCode from "qrcode";
import { createServiceClient } from "@/lib/supabase/server";
import { STORE_COLUMNS } from "@/lib/stores";
import { SOLAR_SOURCE, kitQty, localProduction, partKindOf, partWarranty, regionOfUF, regionalProduction, specNumber } from "@/lib/kit";
import { loadSolarMaterials } from "@/lib/solar-materials";
import { payLabel } from "@/lib/sale-payment";
import { siteUrl } from "@/lib/store";
import { storeHeader, type ReceiptStore } from "@/app/recibo/receipt-utils";

/** Validade da proposta, em dias. */
export const PROPOSAL_DAYS = 15;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Proposal = {
  id: string;
  code: string;
  store: ReturnType<typeof storeHeader>;
  seller: string | null;
  client: { name: string; place: string; whatsapp: string | null; kwh: number | null; billCents: number | null };
  kwp: number | null;
  kitName: string | null;
  parts: { qty: string; name: string; warranty: string | null }[];
  materials: { qty: number; name: string }[];
  production: { kwh: number; source: string; place: string } | null;
  economyCents: number | null;
  totalCents: number | null;
  payment: string | null;
  link: string;
  qrSvg: string;
};

type PartRow = { quantity: number; unit: string; part: { name: string; specs: Record<string, unknown> | null; warranty: string | null } | null };

export async function loadProposal(by: { id?: string; token?: string }): Promise<Proposal | null> {
  const key = by.token ?? by.id ?? "";
  if (!UUID.test(key)) return null;
  const db = createServiceClient();
  const { data: q } = await db
    .from("solar_quotes")
    .select("id, code, store_id, handled_by, name, city, state, whatsapp, bill_kwh, bill_value_cents, product_id, system_kwp, proposal_cents, closed_cents, paid_with, paid_installments, receipt_token")
    .eq(by.token ? "receipt_token" : "id", key)
    .maybeSingle();
  if (!q) return null;
  const [{ data: store }, { data: seller }, { data: kit }, { data: lines }, mats] = await Promise.all([
    db.from("stores").select(STORE_COLUMNS).eq("id", q.store_id).maybeSingle(),
    q.handled_by ? db.from("staff_users").select("display_name").eq("user_id", q.handled_by).maybeSingle() : Promise.resolve({ data: null }),
    q.product_id ? db.from("products").select("name, specs").eq("id", q.product_id).maybeSingle() : Promise.resolve({ data: null }),
    q.product_id
      ? db.from("kit_items").select("quantity, unit, sort_order, part:products!kit_items_part_id_fkey(name, specs, warranty)").eq("kit_id", q.product_id).order("sort_order")
      : Promise.resolve({ data: [] }),
    loadSolarMaterials(q.id, q.store_id, q.product_id),
  ]);
  const st = store as unknown as ReceiptStore | null;
  const k = kit as { name: string; specs: Record<string, unknown> | null } | null;
  const kwp = q.system_kwp ?? (k ? specNumber(k.specs?.potencia_kwp) || null : null);
  // produção: a da cidade da loja (medida ou irradiação); sem ela, a média da região (Atlas INPE)
  const regional = (k2: number) => {
    const r = regionalProduction(k2).find((x) => x.id === regionOfUF(st?.state));
    return r ? { place: r.name, kwh: r.kwh, source: SOLAR_SOURCE } : null;
  };
  const production = kwp && st ? localProduction(kwp, st) ?? regional(kwp) : null;
  // economia: o que a produção cobre da conta (nunca mais do que o consumo), pela tarifa da própria conta
  const tariff = q.bill_value_cents && q.bill_kwh ? q.bill_value_cents / q.bill_kwh : null;
  const economyCents = production && tariff ? Math.round(Math.min(production.kwh, q.bill_kwh ?? production.kwh) * tariff) : null;
  const link = new URL(`/proposta/${q.receipt_token}`, siteUrl()).toString();
  return {
    id: q.id,
    code: q.code,
    store: storeHeader(st),
    seller: (seller as { display_name: string | null } | null)?.display_name ?? null,
    client: {
      name: q.name,
      place: [q.city, q.state].filter(Boolean).join("/"),
      whatsapp: q.whatsapp,
      kwh: q.bill_kwh,
      billCents: q.bill_value_cents,
    },
    kwp,
    kitName: k?.name ?? null,
    parts: ((lines ?? []) as unknown as PartRow[]).map((l) => ({
      qty: kitQty(l.quantity, l.unit),
      name: l.part?.name ?? "Item",
      warranty: l.part?.warranty || partWarranty(partKindOf(l.part?.specs), l.part?.specs ?? null),
    })),
    materials: mats.items.map((i) => ({ qty: i.quantity, name: i.label })),
    production,
    economyCents,
    totalCents: q.closed_cents ?? q.proposal_cents ?? (mats.suggestedCents || null),
    payment: payLabel(q.paid_with, q.paid_installments),
    link,
    qrSvg: await QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M" }),
  };
}
