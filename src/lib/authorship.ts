/**
 * Autoria: quem criou / alterou cada registro e o histórico de mudanças (migration 0040, docs/AUDITORIA.md).
 * Só servidor. Lê com a chave de serviço: chame só em telas que já conferiram a permissão.
 *
 * As colunas created_by/updated_by/… e a tabela change_log entram nos tipos com `npm run db:types`;
 * até lá (e se a 0040 ainda não foi aplicada) as consultas falham em silêncio e as telas só não mostram a autoria.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/server";
import { brl } from "@/lib/format";

export type Stamp = {
  created_at: string | null;
  created_by: string | null;
  created_via: string | null;
  updated_at: string | null;
  updated_by: string | null;
  updated_via: string | null;
};

export type ChangeEntry = {
  id: number;
  table_name: string;
  row_key: string;
  op: "insert" | "update" | "delete";
  changes: Record<string, unknown>;
  actor: string | null;
  via: string | null;
  at: string;
};

const STAMP_COLUMNS = "created_at, created_by, created_via, updated_at, updated_by, updated_via";

// sem tipos de propósito: colunas novas (ver comentário no topo)
const db = () => createServiceClient() as unknown as SupabaseClient;

/** Por onde a ação entrou, quando não há uma pessoa (ou para completar a informação). */
const VIA_LABEL: Record<string, string> = {
  mercado_pago: "Mercado Pago",
  mp_verificacao: "verificação do Mercado Pago",
  rotina_expirar: "rotina de expirar pedidos",
  servidor: "",
  sistema: "",
  site: "site",
  painel: "painel",
};

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** Carimbo de um registro. `key` vazio = primeira linha da tabela (tabelas de linha única, como configurações). */
export async function getStamp(table: string, key?: string | number, keyCol = "id"): Promise<Stamp | null> {
  let q = db().from(table).select(STAMP_COLUMNS).limit(1);
  if (key !== undefined) q = q.eq(keyCol, key);
  const { data, error } = await q.maybeSingle();
  if (error || !data) return null;
  return data as Stamp;
}

/** Nomes para mostrar: equipe pelo nome no painel; cliente como "Cliente: Fulano". */
export async function actorNames(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (!uniq.length) return names;
  const [{ data: profiles }, { data: staff }] = await Promise.all([
    db().from("profiles").select("id, full_name").in("id", uniq),
    db().from("staff_users").select("user_id, display_name").in("user_id", uniq),
  ]);
  for (const p of (profiles ?? []) as { id: string; full_name: string | null }[]) names.set(p.id, `Cliente: ${p.full_name || "sem nome"}`);
  for (const s of (staff ?? []) as { user_id: string; display_name: string | null }[]) names.set(s.user_id, s.display_name || "Equipe");
  return names;
}

/** "Maria" · "Cliente: João" · "Sistema · Mercado Pago" · null quando não há informação (registro antigo). */
export function whoLabel(id: string | null, via: string | null, names: Map<string, string>): string | null {
  if (id) {
    const name = names.get(id) ?? "usuário removido";
    // pessoa da equipe comprando como cliente: deixa claro que foi pelo site, não pelo painel
    return via === "site" && !name.startsWith("Cliente:") ? `${name} (pelo site)` : name;
  }
  if (!via) return null;
  if (via === "site") return "Visitante do site"; // sem login (ex.: avise-me sem conta)
  const v = VIA_LABEL[via] ?? via;
  return v && v !== "site" && v !== "painel" ? `Sistema · ${v}` : "Sistema";
}

/** Histórico completo (parte B) de alguns registros. `keys` null = todos os registros da tabela. */
export async function getChanges(sources: { table: string; keys: string[] | null }[], limit = 30): Promise<ChangeEntry[]> {
  const results = await Promise.all(
    sources.map(async ({ table, keys }) => {
      if (keys && !keys.length) return [];
      let q = db().from("change_log").select("id, table_name, row_key, op, changes, actor, via, at").eq("table_name", table);
      if (keys) q = q.in("row_key", keys);
      const { data, error } = await q.order("at", { ascending: false }).limit(limit);
      return error ? [] : ((data ?? []) as ChangeEntry[]);
    })
  );
  return results.flat().sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id).slice(0, limit);
}

/* ---------- nomes dos campos e formato dos valores, em português ---------- */

type Kind = "money" | "bool" | "pct" | "text" | "date" | "list" | "ref";
const F = (label: string, kind: Kind = "text") => ({ label, kind });

const FIELDS: Record<string, Record<string, { label: string; kind: Kind }>> = {
  products: {
    name: F("Nome"), slug: F("Endereço da página"), brand: F("Marca"), description: F("Descrição"), specs: F("Especificações"),
    active: F("Ativo", "bool"), category_id: F("Categoria", "ref"), binho_pick: F("Selo Escolha do dono", "bool"),
    binho_note: F("Frase do selo"), video_path: F("Vídeo"), free_shipping: F("Frete grátis", "bool"),
    shipping_extra_cents: F("Acréscimo de frete", "money"), pix_discount_pct: F("Desconto Pix próprio", "pct"),
    max_installments: F("Parcelas máximas próprias"), interest_free_installments: F("Sem juros até (próprio)"),
  },
  product_variants: {
    name: F("Nome da variação"), sku: F("SKU"), price_cents: F("Preço", "money"), promo_price_cents: F("Preço promocional", "money"),
    min_stock: F("Estoque mínimo"), active: F("Ativa", "bool"),
  },
  coupons: {
    code: F("Código"), description: F("Descrição"), kind: F("Tipo"), value: F("Valor"), active: F("Ativo", "bool"),
    starts_at: F("Começa em", "date"), ends_at: F("Termina em", "date"), max_uses: F("Limite de usos"),
    max_uses_per_user: F("Limite por cliente"), min_subtotal_cents: F("Pedido mínimo", "money"), scope: F("Alcance"),
    category_id: F("Categoria", "ref"), product_id: F("Produto", "ref"), variant_id: F("Variação", "ref"),
  },
  coupon_stores: { store_id: F("Loja", "ref") },
  store_settings: {
    pix_discount_pct: F("Desconto no Pix", "pct"), min_installment_cents: F("Parcela mínima", "money"),
    max_installments: F("Parcelas máximas"), interest_free_installments: F("Sem juros até"),
    pix_stacks_with_coupon: F("Pix acumula com cupom", "bool"), reserve_minutes: F("Reserva Pix/cartão (min)"),
    seller_direct_hours: F("“Combinar com vendedor” (h)"), release_link_hours: F("Link de liberação (h)"),
    owner_name: F("Nome no selo"), owner_instagram: F("Instagram do dono"), owner_photo_path: F("Foto do dono"),
  },
  service_areas: {
    name: F("Nome"), cep_start: F("CEP inicial"), cep_end: F("CEP final"), delivery_fee_cents: F("Valor da entrega", "money"),
    free_above_cents: F("Frete grátis acima de", "money"), active: F("Ativa", "bool"), store_id: F("Loja", "ref"),
  },
  stores: {
    name: F("Nome"), city: F("Cidade"), state: F("UF"), cep: F("CEP"), street: F("Rua"), number: F("Número"),
    district: F("Bairro"), complement: F("Complemento"), whatsapp: F("WhatsApp"), phone: F("Telefone"), hours: F("Horário"),
    pickup_enabled: F("Retirada na loja", "bool"), cnpj: F("CNPJ"), active: F("Ativa", "bool"), sort_order: F("Ordem"),
    online: F("Vende pelo site", "bool"), is_default: F("Loja principal", "bool"),
  },
  staff_users: {
    display_name: F("Nome"), role_id: F("Cargo", "ref"), active: F("Ativo", "bool"), all_stores: F("Todas as lojas", "bool"),
  },
  roles: { name: F("Nome do cargo") },
};

function fmtValue(v: unknown, kind: Kind): string {
  if (v === null || v === undefined || v === "") return "—";
  switch (kind) {
    case "money":
      return typeof v === "number" ? brl(v) : String(v);
    case "bool":
      return v ? "sim" : "não";
    case "pct":
      return `${Number(v).toLocaleString("pt-BR")}%`;
    case "date":
      return fmtDateTime(String(v));
    case "ref":
      return "(alterado)";
    default:
      if (Array.isArray(v)) return v.join(", ") || "—";
      if (typeof v === "object") return "(alterado)";
      const s = String(v);
      return s.length > 80 ? `${s.slice(0, 80)}…` : s;
  }
}

/** Uma linha legível por campo alterado: "Preço: R$ 4.490,00 → R$ 4.290,00". */
export function describeChange(e: ChangeEntry): string[] {
  const fields = FIELDS[e.table_name] ?? {};
  if (e.op !== "update") return [];
  return Object.entries(e.changes as Record<string, { de: unknown; para: unknown }>).map(([col, d]) => {
    const f = fields[col] ?? { label: col, kind: "text" as Kind };
    return f.kind === "ref" || (f.kind === "text" && typeof d?.para === "object" && d?.para !== null)
      ? `${f.label} alterado`
      : `${f.label}: ${fmtValue(d?.de, f.kind)} → ${fmtValue(d?.para, f.kind)}`;
  });
}
