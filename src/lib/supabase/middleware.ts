import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Renova a sessão a cada request e protege /admin e /conta.
 * A checagem de cargo em /admin é feita no layout (consulta staff_users com RLS);
 * aqui só exigimos usuário logado.
 */
export async function updateSession(request: NextRequest) {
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

  if (!user && protectedPrefixes.some((p) => pathname.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    url.searchParams.set("next", pathname + request.nextUrl.search); // mantém ?liberacao=…
    return NextResponse.redirect(url);
  }

  return response;
}
