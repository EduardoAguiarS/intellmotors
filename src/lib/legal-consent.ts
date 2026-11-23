import { createServiceClient } from "@/lib/supabase/server";
import { LEGAL_VERSION } from "@/lib/legal-version";

/* Aceite dos Termos e da Política + escolha de ofertas (0048 · ROADMAP F1). Só servidor (chave de serviço). */

export type AcceptSource = "signup" | "first_access" | "update";

/** A pessoa ainda não aceitou a versão vigente? (nunca aceitou ou aceitou uma versão antiga) */
export async function needsLegalAcceptance(userId: string) {
  const { data } = await createServiceClient().from("profiles").select("legal_version").eq("id", userId).maybeSingle();
  return (data?.legal_version ?? null) !== LEGAL_VERSION;
}

/**
 * Registra o aceite da versão vigente (no perfil e no histórico).
 * marketing: true/false grava a escolha de ofertas; undefined mantém como está.
 */
export async function acceptLegal(userId: string, source: AcceptSource, o: { marketing?: boolean; userAgent?: string | null } = {}) {
  const db = createServiceClient();
  const now = new Date().toISOString();
  const { error } = await db
    .from("profiles")
    .update({
      legal_version: LEGAL_VERSION,
      legal_accepted_at: now,
      ...(o.marketing === undefined ? {} : { marketing_opt_in: o.marketing, marketing_opt_in_at: now }),
    })
    .eq("id", userId);
  if (error) throw error;
  const { error: e2 } = await db
    .from("legal_acceptances")
    .insert({ user_id: userId, version: LEGAL_VERSION, source, user_agent: o.userAgent?.slice(0, 300) ?? null });
  if (e2) throw e2;
}
