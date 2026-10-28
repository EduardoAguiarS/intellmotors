/**
 * Dados de contato da loja usados no site.
 * Regras de pagamento (Pix, parcelas) NÃO ficam aqui: vêm de store_settings (lib/settings.ts + lib/payment.ts).
 *
 * PROVISÓRIO (multiloja): enquanto o site não lê as lojas do banco (etapa 4 em docs/MULTILOJA.md), estes dados
 * precisam ficar IGUAIS aos da loja principal em Painel → Lojas. Na etapa 4 o contato passa a vir da loja.
 */
export const STORE = {
  name: "Intell Solar & Motors", // assinatura nas mensagens de WhatsApp ("Aqui é da …")
  whatsapp: "5518997664152", // DDI + DDD + número, só dígitos
  whatsappDisplay: "(18) 99766-4152",
  address: "Av. Tiradentes, 646 — Parque São Francisco — Presidente Venceslau/SP",
  hours: "Seg–Sex 9h–18h · Sáb 9h–13h",
};

/* O dono da loja (selo "Escolha do Binho") é configurado no painel: veja getOwner() em lib/settings.ts. */

/**
 * Link de WhatsApp. Usa api.whatsapp.com/send em vez de wa.me: o redirecionamento do wa.me
 * estraga emojis no texto (🔥 vira "��"); o endereço completo entrega o texto intacto.
 */
function waUrl(phone: string | null, text?: string) {
  const q = new URLSearchParams();
  if (phone) q.set("phone", phone);
  if (text) q.set("text", text);
  return `https://api.whatsapp.com/send?${q.toString().replace(/\+/g, "%20")}`;
}

/** WhatsApp da loja. */
export function waLink(text?: string) {
  return waUrl(STORE.whatsapp, text);
}

/** Compartilhar no WhatsApp (a pessoa escolhe o contato). */
export function waShare(text: string) {
  return waUrl(null, text);
}

/** WhatsApp para o número do CLIENTE (usado pelo painel). Aceita com ou sem 55, com ou sem máscara. */
export function waTo(phone: string | null | undefined, text?: string) {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  return waUrl(d, text);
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
