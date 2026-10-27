import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Renova a sessão a cada request e protege /admin e /conta.
 * A checagem de cargo em /admin é feita no layout (consulta staff_users com RLS);
 * aqui só exigimos usuário logado.
 */
export async function updateSession(request: NextRequest) {
  // Login que voltou para a página errada (ex.: o Supabase devolveu para a home com ?code=):
  // encaminha para /auth/callback, que troca o código pela sessão.
  const stray = request.nextUrl.searchParams.get("code");
  if (stray && request.nextUrl.pathname !== "/auth/callback") {
    const url = request.nextUrl.clone();
    const next = request.nextUrl.pathname;
    url.pathname = "/auth/callback";
    url.search = "";
    url.searchParams.set("code", stray);
    url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }

  // o layout do painel precisa saber a página atual (para não exigir cargo na tela de login do painel)
  request.headers.set("x-pathname", request.nextUrl.pathname);

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getClaims() valida o JWT localmente (chaves públicas em cache) e só vai à rede quando precisa renovar a sessão.
  // getUser() fazia uma chamada ao Supabase Auth em TODO request.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;
  const { pathname } = request.nextUrl;
  const protectedPrefixes = ["/admin", "/conta", "/checkout", "/pedido"];

  // painel: login próprio dentro de /admin (o app instalado do painel não sai de /admin)
  const panelPublic = pathname === "/admin/entrar" || pathname === "/admin/sessao" || pathname === "/admin/sair";
  if (!user && pathname.startsWith("/admin") && !panelPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/entrar";
    url.search = "";
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  if (!user && !pathname.startsWith("/admin") && protectedPrefixes.some((p) => pathname.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    url.searchParams.set("next", pathname + request.nextUrl.search); // mantém ?liberacao=…
    return NextResponse.redirect(url);
  }

  return response;
}
