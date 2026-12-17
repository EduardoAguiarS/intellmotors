import { createClient } from "@/lib/supabase/server";
import type { GatewayStatus } from "@/lib/payment-gateway";

/**
 * Pergunta à Edge Function pagamento-status se as chaves do gateway existem e se a conta responde (com a sessão
 * do operador; a função confere a permissão de novo). null = a função não respondeu (não publicada ou fora do ar).
 */
export async function fetchGatewayStatus(gateway: string): Promise<GatewayStatus | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.functions.invoke("pagamento-status", { body: { gateway } });
  if (error || !data || typeof data !== "object" || !("connection" in data)) {
    if (error) console.error("pagamento-status", error);
    return null;
  }
  return data as GatewayStatus;
}

/** Chave pública do cartão (Vercel). Só diz se existe. */
export const hasPublicKey = () => !!process.env.NEXT_PUBLIC_MP_PUBLIC_KEY;

/** Instalação de produção na Vercel (modo de teste do gateway não pode ser ligado aqui). */
export const isProduction = () => process.env.VERCEL_ENV === "production";
