/*
 * Consentimento de cookies (LGPD · ROADMAP F1). Funciona no navegador; parseConsent também serve no servidor.
 * Essenciais (login, sacola, loja escolhida) sempre funcionam. Medição de visitas (analytics) só com "accepted":
 * qualquer analytics que for ligado deve checar analyticsAllowed() antes de carregar.
 */

export const CONSENT_COOKIE = "intell_cookies";
export type CookieConsent = "accepted" | "rejected";

/** Disparado quando a pessoa escolhe (detail = "accepted" | "rejected"). */
export const CONSENT_EVENT = "intell:cookie-consent";
/** Disparado pelo link "Cookies" do rodapé para reabrir a barra. */
export const CONSENT_OPEN_EVENT = "intell:cookie-consent-open";

const SIX_MONTHS = 60 * 60 * 24 * 180;

/** Lê a escolha de um texto de cookies ("a=1; intell_cookies=accepted"). Sem escolha ou valor estranho = null. */
export function parseConsent(cookies: string | null | undefined): CookieConsent | null {
  const m = (cookies ?? "").match(new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE}=(accepted|rejected)(?:;|$)`));
  return (m?.[1] as CookieConsent | undefined) ?? null;
}

export function readConsent(): CookieConsent | null {
  if (typeof document === "undefined") return null;
  return parseConsent(document.cookie);
}

export function writeConsent(v: CookieConsent) {
  document.cookie = `${CONSENT_COOKIE}=${v}; Max-Age=${SIX_MONTHS}; Path=/; SameSite=Lax`;
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: v }));
}

/** Esquece a escolha e reabre a barra (link "Cookies" do rodapé). */
export function reopenConsent() {
  document.cookie = `${CONSENT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}

/** O analytics pode carregar? Só depois do "Aceitar". */
export function analyticsAllowed() {
  return readConsent() === "accepted";
}
