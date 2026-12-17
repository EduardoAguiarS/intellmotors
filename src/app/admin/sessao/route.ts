import { NextResponse, type NextRequest } from "next/server";
import { CAPTCHA_MSG, captchaFrom, captchaMissing, isCaptchaError } from "@/lib/captcha";
import { createClient } from "@/lib/supabase/server";

/*
 * Login do painel (formulário de /admin/entrar).
 * É uma rota com envio de formulário clássico (e não Server Action) de propósito: a resposta
 * recarrega a página inteira, e o painel aparece já com o menu. Com Server Action o Next
 * reaproveitaria o layout "sem menu" da tela de login.
 * Tudo acontece dentro de /admin: o app instalado do painel nunca sai para a loja.
 */

const safeNext = (n: FormDataEntryValue | null) => {
  const s = String(n ?? "/admin");
  return s.startsWith("/admin") && !s.startsWith("/admin/entrar") ? s : "/admin";
};

export async function POST(req: NextRequest) {
  const fd = await req.formData();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const next = safeNext(fd.get("next"));

  const back = (params: Record<string, string>) => {
    const url = new URL("/admin/entrar", req.url);
    Object.entries({ ...params, next }).forEach(([k, v]) => url.searchParams.set(k, v));
    return NextResponse.redirect(url, { status: 303 });
  };

  if (!email || !password) return back({ erro: "Informe e-mail e senha." });
  const captchaToken = captchaFrom(fd);
  if (captchaMissing(captchaToken)) return back({ erro: CAPTCHA_MSG, email });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
  if (error || !data.user) {
    const msg = isCaptchaError(error)
      ? CAPTCHA_MSG
      : error?.message.includes("Email not confirmed")
        ? "Confirme seu e-mail antes de entrar (veja a caixa de entrada e o spam)."
        : "E-mail ou senha inválidos.";
    return back({ erro: msg, email });
  }

  // só equipe ativa entra no painel (as regras do banco também barram, isto é para a mensagem)
  const { data: staff } = await supabase.from("staff_users").select("user_id").eq("user_id", data.user.id).eq("active", true).maybeSingle();
  if (!staff) {
    await supabase.auth.signOut();
    return back({ erro: "Esta conta não tem acesso ao painel. Fale com o administrador da loja.", email });
  }

  return NextResponse.redirect(new URL(next, req.url), { status: 303 });
}
