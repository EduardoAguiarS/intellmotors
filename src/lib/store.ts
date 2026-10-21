/**
 * Dados de contato da loja usados no site.
 * Regras de pagamento (Pix, parcelas) NÃO ficam aqui: vêm de store_settings (lib/settings.ts + lib/payment.ts).
 */
export const STORE = {
  name: "Intell Motors",
  whatsapp: "5518997664152", // DDI + DDD + número, só dígitos
  whatsappDisplay: "(18) 99766-4152",
  address: "Av. Tiradentes, 646 — Presidente Venceslau/SP",
  hours: "Seg–Sex 8h–18h · Sáb 8h–12h",
};

export function waLink(text?: string) {
  return `https://wa.me/${STORE.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export const CATEGORY_EMOJI: Record<string, string> = {
  "patinetes-eletricos": "🛴",
  "motos-eletricas": "🛵",
  "triciclos-drift": "🏎️",
  "bikes-eletricas": "🚲",
  acessorios: "⛑️",
  "pecas-manutencao": "🔧",
};
