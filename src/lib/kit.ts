/**
 * Peças e composição do kit solar (ROADMAP B2, parte 1, 24/11/2026). Arquivo puro (servidor e navegador).
 * A peça é um produto de categoria fora do site; o tipo dela fica em specs.tipo_peca e a ficha segue o tipo.
 */

export type PartKind = "placa" | "inversor" | "estrutura" | "cabo" | "protecao" | "outro";

export const PART_KINDS: { id: PartKind; label: string; icon: string }[] = [
  { id: "placa", label: "Placa solar", icon: "🟦" },
  { id: "inversor", label: "Inversor", icon: "⚡" },
  { id: "estrutura", label: "Estrutura de fixação", icon: "🔩" },
  { id: "cabo", label: "Cabo e conector", icon: "🔌" },
  { id: "protecao", label: "Proteção (string box, DPS)", icon: "🛡️" },
  { id: "outro", label: "Outro material", icon: "📦" },
];

export type PartSpec = { key: string; label: string; unit: string; type: "number" | "text"; placeholder: string };

/** Ficha de cada tipo de peça (gravada em products.specs da peça, junto com tipo_peca). */
export const PART_SPECS: Record<PartKind, PartSpec[]> = {
  placa: [
    { key: "potencia_w", label: "Potência (W)", unit: "W", type: "number", placeholder: "620" },
    { key: "tecnologia", label: "Tecnologia", unit: "", type: "text", placeholder: "Bifacial N-Type, vidro duplo" },
    { key: "comprimento_mm", label: "Comprimento (mm)", unit: "mm", type: "number", placeholder: "2382" },
    { key: "largura_mm", label: "Largura (mm)", unit: "mm", type: "number", placeholder: "1134" },
    { key: "peso_kg", label: "Peso (kg)", unit: "kg", type: "number", placeholder: "32,5" },
    { key: "garantia_defeito_anos", label: "Garantia contra defeito (anos)", unit: "anos", type: "number", placeholder: "15" },
    { key: "garantia_eficiencia_anos", label: "Garantia de eficiência (anos)", unit: "anos", type: "number", placeholder: "30" },
  ],
  inversor: [
    { key: "potencia_kw", label: "Potência (kW)", unit: "kW", type: "number", placeholder: "3" },
    { key: "tipo_inversor", label: "Tipo", unit: "", type: "text", placeholder: "Convencional ou Microinversor" },
    { key: "mppt", label: "MPPT (quantidade)", unit: "", type: "number", placeholder: "1" },
    { key: "rede", label: "Rede", unit: "", type: "text", placeholder: "220 V monofásico" },
    { key: "garantia_anos", label: "Garantia (anos)", unit: "anos", type: "number", placeholder: "10" },
  ],
  estrutura: [
    { key: "telhado", label: "Tipo de telhado", unit: "", type: "text", placeholder: "Colonial, fibrocimento, metálico, laje, solo…" },
    { key: "garantia_anos", label: "Garantia (anos)", unit: "anos", type: "number", placeholder: "10" },
  ],
  cabo: [
    { key: "bitola_mm2", label: "Bitola (mm²)", unit: "mm²", type: "number", placeholder: "4" },
    { key: "cor", label: "Cor ou modelo", unit: "", type: "text", placeholder: "Preto, vermelho, conector MC4…" },
  ],
  protecao: [{ key: "descricao", label: "Descrição", unit: "", type: "text", placeholder: "String box 1 entrada, DPS 275 V…" }],
  outro: [{ key: "descricao", label: "Descrição", unit: "", type: "text", placeholder: "Placa de advertência, abraçadeiras…" }],
};

export const KIT_UNITS: { id: "un" | "m" | "par" | "kit"; label: string }[] = [
  { id: "un", label: "unidade(s)" },
  { id: "m", label: "metro(s)" },
  { id: "par", label: "par(es)" },
  { id: "kit", label: "kit(s)" },
];

export const isPartKind = (v: unknown): v is PartKind => PART_KINDS.some((k) => k.id === v);
export const partKindOf = (specs: unknown): PartKind | null => {
  const t = specs && typeof specs === "object" ? (specs as Record<string, unknown>).tipo_peca : null;
  return isPartKind(t) ? t : null;
};

/** número de um campo da ficha ("2,48", "620", 620); vazio ou inválido = 0 */
export function specNumber(v: unknown): number {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim().replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export type KitLine = { quantity: number; name: string; specs: Record<string, unknown> | null };

/** chaves da ficha do kit que o painel calcula a partir das peças (as outras, como a geração, continuam digitadas) */
export const COMPUTED_KIT_KEYS = ["potencia_kwp", "placas_qtd", "placa_w", "inversor", "area_m2"] as const;

/**
 * Ficha do kit a partir das peças: potência total (kWp), quantidade de placas, potência da placa (se todas iguais),
 * inversor(es) e área no telhado (soma das placas). Só devolve o que dá para calcular.
 */
export function computeKitSpecs(lines: KitLine[]): Partial<Record<(typeof COMPUTED_KIT_KEYS)[number], number | string>> {
  const panels = lines.filter((l) => partKindOf(l.specs) === "placa");
  const inverters = lines.filter((l) => partKindOf(l.specs) === "inversor");
  const out: Partial<Record<(typeof COMPUTED_KIT_KEYS)[number], number | string>> = {};

  const placas = panels.reduce((s, l) => s + l.quantity, 0);
  const watts = panels.reduce((s, l) => s + l.quantity * specNumber(l.specs?.potencia_w), 0);
  const area = panels.reduce((s, l) => s + (l.quantity * specNumber(l.specs?.comprimento_mm) * specNumber(l.specs?.largura_mm)) / 1e6, 0);
  const panelW = [...new Set(panels.map((l) => specNumber(l.specs?.potencia_w)).filter((w) => w > 0))];

  if (placas > 0) out.placas_qtd = placas;
  if (watts > 0) out.potencia_kwp = Math.round(watts / 10) / 100;
  if (panelW.length === 1) out.placa_w = panelW[0];
  if (area > 0) out.area_m2 = Math.round(area * 10) / 10;
  if (inverters.length) out.inversor = inverters.map((l) => (l.quantity > 1 ? l.quantity + "× " : "") + l.name).join(" + ");
  return out;
}

/* ---------- página do kit no site (25/11/2026) ---------- */

/** Resumo de uma peça para a tabela "O que vem no kit" (ex.: "Bifacial N-Type | 620 W"). */
export function partSummary(kind: PartKind | null, specs: Record<string, unknown> | null): string {
  const s = specs ?? {};
  const v = (k: string) => String(s[k] ?? "").trim();
  const parts: string[] =
    kind === "placa" ? [v("tecnologia"), v("potencia_w") && `${v("potencia_w")} W`]
    : kind === "inversor" ? [v("tipo_inversor"), v("rede"), v("mppt") && `${v("mppt")} MPPT`]
    : kind === "estrutura" ? [v("telhado")]
    : kind === "cabo" ? [v("bitola_mm2") && `${v("bitola_mm2")} mm²`, v("cor")]
    : [v("descricao")];
  return parts.filter(Boolean).join(" | ");
}

/** Garantia da peça em texto (placa: defeito + eficiência; inversor e estrutura: anos). */
export function partWarranty(kind: PartKind | null, specs: Record<string, unknown> | null): string | null {
  const s = specs ?? {};
  if (kind === "placa") {
    const d = specNumber(s.garantia_defeito_anos);
    const e = specNumber(s.garantia_eficiencia_anos);
    const t = [d ? `${d} anos contra defeito` : "", e ? `${e} anos de eficiência` : ""].filter(Boolean).join(" | ");
    return t || null;
  }
  const g = specNumber(s.garantia_anos);
  return g ? `Garantia de ${g} anos` : null;
}

/** Linhas de especificação da peça (sem as garantias, que viram selo). */
export function partSpecRows(kind: PartKind | null, specs: Record<string, unknown> | null): { label: string; value: string }[] {
  if (!kind) return [];
  const s = specs ?? {};
  return PART_SPECS[kind]
    .filter((f) => !f.key.startsWith("garantia") && String(s[f.key] ?? "").trim() !== "")
    .map((f) => ({ label: f.label.replace(/ \(.*\)$/, ""), value: `${String(s[f.key]).trim()}${f.unit && f.type === "number" ? ` ${f.unit}` : ""}` }));
}

/** Quantidade como aparece na tabela: 3 · 25m · 2 pares · 1 kit */
export function kitQty(quantity: number, unit: string): string {
  const n = Number.isInteger(quantity) ? String(quantity) : quantity.toLocaleString("pt-BR");
  if (unit === "m") return `${n}m`;
  if (unit === "par") return `${n} ${quantity === 1 ? "par" : "pares"}`;
  if (unit === "kit") return `${n} kit`;
  return n;
}

/**
 * Produção estimada por região (kWh/mês) = kWp × irradiação média (kWh/m² por dia) × 30 dias × rendimento do sistema.
 * Irradiação global horizontal média diária por região: Atlas Brasileiro de Energia Solar, 2ª ed. (INPE, 2017).
 */
export const SOLAR_REGIONS = [
  { id: "sul", name: "Sul", hsp: 4.44 },
  { id: "sudeste", name: "Sudeste", hsp: 4.95 },
  { id: "centro-oeste", name: "Centro-Oeste", hsp: 5.08 },
  { id: "norte", name: "Norte", hsp: 4.82 },
  { id: "nordeste", name: "Nordeste", hsp: 5.48 },
] as const;
export const SOLAR_SOURCE = "Atlas Brasileiro de Energia Solar, 2ª ed. (INPE, 2017)";

const UF_REGION: Record<string, string> = {
  PR: "sul", SC: "sul", RS: "sul",
  SP: "sudeste", RJ: "sudeste", MG: "sudeste", ES: "sudeste",
  MT: "centro-oeste", MS: "centro-oeste", GO: "centro-oeste", DF: "centro-oeste",
  AC: "norte", AM: "norte", AP: "norte", PA: "norte", RO: "norte", RR: "norte", TO: "norte",
};
/** região da UF (nordeste para as demais); null sem UF */
export const regionOfUF = (uf: string | null | undefined): string | null => (uf ? UF_REGION[uf.toUpperCase()] ?? "nordeste" : null);

/**
 * Produção na cidade da loja, pela melhor fonte que a loja informou (0063):
 * geração medida (kWh por kWp por mês) > irradiação da cidade (CRESESB) × 30 × 80%. Sem nenhuma, null.
 */
export function localProduction(
  kwp: number,
  store: { city: string; state: string | null; solar_irradiance?: number | null; solar_yield_kwh_kwp?: number | null }
): { place: string; kwh: number; source: string } | null {
  if (!(kwp > 0)) return null;
  const place = store.state ? `${store.city}/${store.state}` : store.city;
  const y = Number(store.solar_yield_kwh_kwp ?? 0);
  if (y > 0) return { place, kwh: Math.round(kwp * y), source: "Média medida em sistemas instalados pela loja na região" };
  const irr = Number(store.solar_irradiance ?? 0);
  if (irr > 0) return { place, kwh: Math.round(kwp * irr * 30 * SYSTEM_EFFICIENCY), source: `Irradiação média de ${store.city} (CRESESB) com 80% de rendimento` };
  return null;
}
export const SYSTEM_EFFICIENCY = 0.8;

export function regionalProduction(kwp: number): { id: string; name: string; kwh: number }[] {
  if (!(kwp > 0)) return [];
  return SOLAR_REGIONS.map((r) => ({ id: r.id, name: r.name, kwh: Math.round(kwp * r.hsp * 30 * SYSTEM_EFFICIENCY) }));
}
