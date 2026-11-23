import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { mergeAnonCart } from "@/lib/cart";
import { needsLegalAcceptance } from "@/lib/legal-consent";

/**
 * Troca o `code` do OAuth / confirmação de e-mail por uma sessão.
 * Quem ainda não aceitou a versão vigente dos Termos e da Política passa por /aceitar-termos (ROADMAP F1):
 * cobre o primeiro login com Google, que não passa pelo formulário de cadastro.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (data.user) {
        await mergeAnonCart(data.user.id);
        // troca de senha não passa pelo aceite (o link de recuperação precisa abrir direto)
        if (next !== "/entrar/nova-senha" && (await needsLegalAcceptance(data.user.id)))
          return NextResponse.redirect(`${origin}/aceitar-termos?next=${encodeURIComponent(next)}`);
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }
  return NextResponse.redirect(`${origin}/entrar?erro=${encodeURIComponent("Link inválido ou expirado")}`);
}
