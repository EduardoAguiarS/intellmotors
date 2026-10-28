import { NextResponse, type NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/**
 * Sair do painel: volta para o login do painel (dentro de /admin, sem sair do app instalado).
 * Se o formulário mandar o endereço de push deste aparelho (LogoutForm), apaga a inscrição da conta que está
 * saindo: o aparelho para de receber os avisos dela. Quem entrar depois volta a receber os próprios avisos
 * sozinho (PushOwnerSync), sem reativar.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  const form = await request.formData().catch(() => null);
  const endpoint = String(form?.get("endpoint") ?? "");
  if (data.user && endpoint.startsWith("https://")) {
    await createServiceClient().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", data.user.id);
  }

  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/admin/entrar", request.url), { status: 303 });
}
