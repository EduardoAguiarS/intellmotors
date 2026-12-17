/**
 * Proteção contra robôs (Cloudflare Turnstile, ROADMAP S2) no login, no cadastro, no "esqueci a senha" e no convite.
 *
 * Como funciona: a tela mostra a caixa "Não sou um robô" (src/components/captcha.tsx), que gera uma prova de uso
 * único. O formulário manda a prova no campo `captcha` e o servidor a repassa ao Supabase Auth, que confere com a
 * Cloudflare (a chave secreta fica só no Supabase: Authentication → Attack Protection).
 *
 * Desligado quando NEXT_PUBLIC_TURNSTILE_SITE_KEY está vazio (desenvolvimento e testes): a caixa não aparece e o
 * Supabase também não pode estar exigindo a prova. Em produção, ligar NESTA ordem: chave na Vercel e publicar,
 * depois ligar no Supabase (senão ninguém consegue entrar). Ver docs/GO-LIVE.md.
 */

export const CAPTCHA_FIELD = "captcha";

export const captchaSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

export const CAPTCHA_MSG = "Não conseguimos confirmar que você não é um robô. Espere a caixa de verificação mostrar “Sucesso” e tente de novo.";

/** Prova enviada pelo formulário (vazio vira undefined, que o Supabase entende como "sem prova"). */
export function captchaFrom(fd: FormData): string | undefined {
  const t = String(fd.get(CAPTCHA_FIELD) ?? "").trim();
  return t || undefined;
}

/** Proteção ligada e o formulário veio sem a prova: avisa antes de chamar o Supabase. */
export function captchaMissing(token: string | undefined): boolean {
  return !!captchaSiteKey && !token;
}

/** Erro do Supabase causado pela prova (vencida, já usada ou ausente). */
export function isCaptchaError(err: { message?: string } | null | undefined): boolean {
  return /captcha/i.test(err?.message ?? "");
}
