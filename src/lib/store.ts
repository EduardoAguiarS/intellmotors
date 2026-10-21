/** Dados da loja usados no site. Mais tarde podem vir da tela de Configurações do CMS. */
export const STORE = {
  name: "Intell Motors",
  whatsapp: "5518997664152", // DDI + DDD + número, só dígitos
  whatsappDisplay: "(18) 99766-4152",
  address: "Av. Tiradentes, 646 — Presidente Venceslau/SP",
  hours: "Seg–Sex 8h–18h · Sáb 8h–12h",
  pixDiscountPct: 5,
  maxInstallments: 12,
  minInstallmentCents: 100000, // parcela em 12x a partir de R$ 1.000
};

export function waLink(text?: string) {
  return `https://wa.me/${STORE.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export const pixPrice = (cents: number) => Math.round(cents * (1 - STORE.pixDiscountPct / 100));

export function installments(cents: number) {
  if (cents < STORE.minInstallmentCents) return null;
  return { n: STORE.maxInstallments, each: Math.round(cents / STORE.maxInstallments) };
}

export const CATEGORY_EMOJI: Record<string, string> = {
  "patinetes-eletricos": "🛴",
  "motos-eletricas": "🛵",
  "triciclos-drift": "🏎️",
  "bikes-eletricas": "🚲",
  acessorios: "⛑️",
  "pecas-manutencao": "🔧",
};
