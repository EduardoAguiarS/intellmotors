/**
 * Dados de contato da loja usados no site.
 * Regras de pagamento (Pix, parcelas) NÃO ficam aqui: vêm de store_settings (lib/settings.ts + lib/payment.ts).
 */
export const STORE = {
  name: "IntellMotors",
  whatsapp: "5518997664152", // DDI + DDD + número, só dígitos
  whatsappDisplay: "(18) 99766-4152",
  address: "Av. Tiradentes, 646 — Presidente Venceslau/SP",
  hours: "Seg–Sex 8h–18h · Sáb 8h–12h",
};

/**
 * O dono da loja, rosto da marca nas redes. Usado no selo "Escolha do Binho".
 * A foto fica em /public/binho.jpg (quadrada, rosto centralizado).
 */
export const OWNER = {
  name: "Binho",
  handle: "@binhosolarbombeiro",
  instagram: "https://www.instagram.com/binhosolarbombeiro/",
  photo: "/binho.jpg",
};

export function waLink(text?: string) {
  return `https://wa.me/${STORE.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

/** WhatsApp para o número do CLIENTE (usado pelo painel). Aceita com ou sem 55, com ou sem máscara. */
export function waTo(phone: string | null | undefined, text?: string) {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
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
