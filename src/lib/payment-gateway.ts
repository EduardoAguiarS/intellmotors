/**
 * Gateways de pagamento online (Painel → Configurações → Pagamentos). Arquivo puro (servidor e navegador).
 *
 * Hoje só o Mercado Pago está ligado ao checkout. Para um segundo (ex.: Asaas):
 *   1) migration: ampliar o check de store_settings.payment_gateway e payment_method_enabled();
 *   2) Edge Functions: o adaptador de criar pagamento e de aviso automático, e o check em pagamento-status;
 *   3) aqui: available = true e os segredos que ele usa.
 */

export type GatewayId = "mercadopago" | "asaas";

export type Gateway = {
  id: GatewayId;
  name: string;
  /** false = aparece na lista como "em breve" (sem adaptador ainda) */
  available: boolean;
  /** nomes dos segredos, para o guia de configuração (nunca os valores) */
  secrets: { name: string; where: "Supabase" | "Vercel"; what: string }[];
};

export const GATEWAYS: Gateway[] = [
  {
    id: "mercadopago",
    name: "Mercado Pago",
    available: true,
    secrets: [
      { name: "MP_ACCESS_TOKEN", where: "Supabase", what: "chave secreta da conta (Access Token)" },
      { name: "MP_WEBHOOK_SECRET", where: "Supabase", what: "assinatura do aviso automático de pagamento" },
      { name: "MP_RECONCILE_SECRET", where: "Supabase", what: "senha da verificação a cada 5 minutos" },
      { name: "NEXT_PUBLIC_MP_PUBLIC_KEY", where: "Vercel", what: "chave pública (formulário do cartão)" },
    ],
  },
  { id: "asaas", name: "Asaas", available: false, secrets: [] },
];

export const gatewayName = (id: string) => GATEWAYS.find((g) => g.id === id)?.name ?? id;

/** Resposta da Edge Function pagamento-status (sem nenhum valor de chave). */
export type GatewayStatus = {
  gateway: string;
  token: boolean;
  webhook: boolean;
  reconcile: boolean;
  test_mode: boolean;
  connection: "ok" | "no_token" | "invalid_token" | "unreachable";
  account: string | null;
};

export const CONNECTION_TEXT: Record<GatewayStatus["connection"], string> = {
  ok: "Conectado",
  no_token: "Falta a chave secreta (Access Token) nos segredos do Supabase",
  invalid_token: "A chave secreta foi recusada pelo gateway (copiada errada ou de outra conta)",
  unreachable: "O gateway não respondeu agora. Tente de novo em instantes",
};

/** O que impede ligar o pagamento online, em texto para o operador. Vazio = pode ligar. */
export function enableProblems(s: GatewayStatus, opts: { card: boolean; publicKey: boolean }): string[] {
  const out: string[] = [];
  if (s.connection !== "ok") out.push(CONNECTION_TEXT[s.connection]);
  if (!s.webhook) out.push("falta o segredo do aviso automático (MP_WEBHOOK_SECRET)");
  if (opts.card && !opts.publicKey) out.push("falta a chave pública do cartão (NEXT_PUBLIC_MP_PUBLIC_KEY na Vercel)");
  return out;
}
