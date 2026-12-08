/**
 * "Entrar" que volta para onde a pessoa estava (08/12/2026): a página atual vai no ?next= do /entrar.
 * A tela de login, o login com Google e o cadastro já respeitam o next. Arquivo puro, testado em tests/unit/login-next.test.ts.
 */
export function loginHref(path: string | null | undefined) {
  const p = path && path.startsWith("/") && !path.startsWith("//") ? path : "/";
  if (p === "/" || /^\/(entrar|auth|aceitar-termos)(\/|\?|$)/.test(p)) return "/entrar";
  return `/entrar?next=${encodeURIComponent(p)}`;
}
