"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CAPTCHA_MSG, captchaFrom, captchaMissing, isCaptchaError } from "@/lib/captcha";
import { passwordProblem } from "@/lib/password";
import { acceptLegal, needsLegalAcceptance } from "@/lib/legal-consent";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { mergeAnonCart } from "@/lib/cart";
import { currentOrigin } from "@/lib/origin";
import { digits, isValidCpf, isValidPhone, parseBirth } from "@/lib/validators";

const safeNext = (n: unknown) => {
  const s = String(n ?? "/");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
};

/* ---------- entrar ---------- */

export async function signInWithEmail(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  const captchaToken = captchaFrom(formData);
  if (captchaMissing(captchaToken)) redirect(`/entrar?erro=${encodeURIComponent(CAPTCHA_MSG)}&next=${encodeURIComponent(next)}`);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
  if (error || !data.user) {
    const msg = isCaptchaError(error)
      ? CAPTCHA_MSG
      : error?.message.includes("Email not confirmed")
        ? "Confirme seu e-mail antes de entrar (veja a caixa de entrada e o spam)."
        : "E-mail ou senha inválidos.";
    redirect(`/entrar?erro=${encodeURIComponent(msg)}&next=${encodeURIComponent(next)}`);
  }
  await mergeAnonCart(data.user.id);
  // ainda não aceitou a versão vigente dos Termos e da Política (ROADMAP F1)
  if (await needsLegalAcceptance(data.user.id)) redirect(`/aceitar-termos?next=${encodeURIComponent(next)}`);
  redirect(next);
}

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  const next = safeNext(formData.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await currentOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect(`/entrar?erro=${encodeURIComponent("Não foi possível iniciar o login com Google")}`);
  redirect(data.url);
}

/* ---------- criar conta (com dados completos) ---------- */

export type SignUpInput = {
  full_name: string;
  cpf: string;
  birth: string;
  phone: string;
  phone_is_whatsapp: boolean;
  accept_terms: boolean;
  marketing: boolean;
  email: string;
  password: string;
  password2: string;
  next: string;
  /** prova do "Não sou um robô" (src/lib/captcha.ts) */
  captcha?: string;
};

export async function signUp(input: SignUpInput): Promise<{ ok: true; loggedIn: boolean; next: string } | { ok: false; error: string; field?: string }> {
  const name = input.full_name.trim().replace(/\s+/g, " ");
  const email = input.email.trim().toLowerCase();
  if (name.split(" ").length < 2) return { ok: false, field: "full_name", error: "Digite seu nome completo (nome e sobrenome)." };
  if (!isValidCpf(input.cpf)) return { ok: false, field: "cpf", error: "CPF inválido. Confira os números." };
  const birth = parseBirth(input.birth);
  if (!birth) return { ok: false, field: "birth", error: "Data de nascimento inválida. Use dd/mm/aaaa." };
  if (!isValidPhone(input.phone)) return { ok: false, field: "phone", error: "Telefone inválido. Use DDD + número." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, field: "email", error: "E-mail inválido." };
  // senha forte (S2, 08/12/2026)
  const pwErr = passwordProblem(input.password, input as { email?: string; cpf?: string });
  if (pwErr) return { ok: false, field: "password", error: pwErr };
  if (input.password !== input.password2) return { ok: false, field: "password2", error: "As senhas não são iguais." };
  if (!input.accept_terms)
    return { ok: false, field: "accept_terms", error: "Para criar a conta, marque que leu e aceita os Termos de uso e a Política de privacidade." };

  // CPF é único: avisa antes, em vez de deixar o cadastro falhar com erro genérico
  const { count } = await createServiceClient().from("profiles").select("*", { count: "exact", head: true }).eq("cpf", digits(input.cpf));
  if (count) return { ok: false, field: "cpf", error: "Este CPF já tem cadastro. Entre com seu e-mail ou use “Esqueci a senha”." };

  const captchaToken = input.captcha?.trim() || undefined;
  if (captchaMissing(captchaToken)) return { ok: false, error: CAPTCHA_MSG };

  const next = safeNext(input.next);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: {
      captchaToken,
      // o trigger handle_new_user copia esses dados para o perfil
      data: {
        full_name: name,
        cpf: digits(input.cpf),
        birth_date: birth,
        phone: digits(input.phone),
        phone_is_whatsapp: input.phone_is_whatsapp,
      },
      emailRedirectTo: `${await currentOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (isCaptchaError(error)) return { ok: false, error: CAPTCHA_MSG };
    const already = /already|registered|exists/i.test(error.message);
    return {
      ok: false,
      field: already ? "email" : undefined,
      error: already ? "Este e-mail já tem cadastro. Entre ou use “Esqueci a senha”." : "Não foi possível criar a conta. Tente de novo.",
    };
  }
  // aceite (versão vigente) e escolha de ofertas, registrados já no cadastro (ROADMAP F1).
  // identities vazio = e-mail já cadastrado (o Supabase não revela): não registra nada.
  if (data.user && data.user.identities?.length) {
    await acceptLegal(data.user.id, "signup", { marketing: input.marketing, userAgent: (await headers()).get("user-agent") }).catch(() => {
      // se falhar, a pessoa aceita em /aceitar-termos no primeiro acesso
    });
  }
  // sem confirmação de e-mail ligada, já volta logado
  if (data.session && data.user) {
    await mergeAnonCart(data.user.id);
    return { ok: true, loggedIn: true, next };
  }
  return { ok: true, loggedIn: false, next };
}

/* ---------- esqueci a senha ---------- */

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) redirect(`/entrar/recuperar?erro=${encodeURIComponent("Digite um e-mail válido.")}`);
  const captchaToken = captchaFrom(formData);
  if (captchaMissing(captchaToken)) redirect(`/entrar/recuperar?erro=${encodeURIComponent(CAPTCHA_MSG)}`);
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await currentOrigin()}/auth/callback?next=${encodeURIComponent("/entrar/nova-senha")}`,
    captchaToken,
  });
  // a prova do robô falhou: o e-mail não saiu, então precisa avisar (não revela nada sobre a conta)
  if (isCaptchaError(error)) redirect(`/entrar/recuperar?erro=${encodeURIComponent(CAPTCHA_MSG)}`);
  // nos outros casos, mesma resposta exista ou não a conta: não revela quem é cliente
  redirect("/entrar/recuperar?enviado=1");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const password2 = String(formData.get("password2") ?? "");
  const back = (msg: string): never => redirect(`/entrar/nova-senha?erro=${encodeURIComponent(msg)}`);
  const pwErr = passwordProblem(password);
  if (pwErr) back(pwErr);
  if (password !== password2) back("As senhas não são iguais.");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/entrar/recuperar?erro=${encodeURIComponent("O link expirou. Peça um novo.")}`);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) back(error.message.includes("different") ? "Use uma senha diferente da anterior." : "Não foi possível alterar a senha.");
  redirect(`/conta?ok=${encodeURIComponent("Senha alterada.")}`);
}

/* compatibilidade: o formulário antigo de cadastro */
export async function signUpWithEmail() {
  redirect("/entrar?modo=cadastro");
}
