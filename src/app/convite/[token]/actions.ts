"use server";

import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { CAPTCHA_MSG, captchaFrom, captchaMissing } from "@/lib/captcha";
import { passwordProblem } from "@/lib/password";
import { acceptInvite, findInvite, inviteState } from "@/lib/invites";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/*
 * Aceitar convite de equipe. O token do link é a "chave": quem tem o link pode entrar
 * com o e-mail do convite. Por isso o link vale 7 dias, uma vez só, e o admin pode cancelar.
 */

function back(token: string, msg: string): never {
  redirect(`/convite/${token}?erro=${encodeURIComponent(msg)}`);
}

async function validInvite(token: string) {
  const invite = await findInvite(token);
  if (!invite || inviteState(invite) !== "valid") redirect(`/convite/${token}`); // a página explica o motivo
  return invite;
}

/** Já está logado com o e-mail do convite: só confirmar. */
export async function acceptWithCurrentAccount(token: string) {
  const user = await getUser();
  if (!user) redirect(`/convite/${token}`);
  const invite = await validInvite(token);
  if ((user.email ?? "").toLowerCase() !== invite.email) back(token, `Este convite é para ${invite.email}. Saia e entre com esse e-mail.`);

  const r = await acceptInvite(invite, user.id);
  if (!r.ok) back(token, r.error);
  redirect("/admin");
}

/** Ainda não tem conta: cria com a senha escolhida, já confirmada, e entra na equipe. */
export async function createAccountAndAccept(token: string, fd: FormData) {
  const invite = await validInvite(token);
  const name = String(fd.get("full_name") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const password = String(fd.get("password") ?? "");
  const password2 = String(fd.get("password2") ?? "");
  if (name.split(" ").length < 2) back(token, "Digite seu nome completo (nome e sobrenome).");
  // mesma regra de senha do resto do sistema (S2): antes daqui só exigia 8 caracteres
  const pwErr = passwordProblem(password, { email: invite.email });
  if (pwErr) back(token, pwErr);
  if (password !== password2) back(token, "As senhas não são iguais.");
  // a prova do robô é conferida antes de criar a conta: sem ela, o login no fim falharia com a conta já criada
  const captchaToken = captchaFrom(fd);
  if (captchaMissing(captchaToken)) back(token, CAPTCHA_MSG);

  // e-mail já confirmado: o convite veio de alguém da loja, que conferiu o e-mail com a pessoa
  const { data, error } = await createServiceClient().auth.admin.createUser({
    email: invite.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error || !data.user) {
    const exists = /already|registered|exists/i.test(error?.message ?? "");
    back(token, exists ? "Este e-mail já tem conta. Use “Entrar” abaixo para aceitar o convite." : "Não foi possível criar a conta. Tente de novo.");
  }

  const r = await acceptInvite(invite, data.user.id);
  if (!r.ok) back(token, `Sua conta foi criada, mas: ${r.error} Fale com quem te convidou.`);

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: invite.email, password, options: { captchaToken } });
  if (signInError)
    redirect(`/admin/entrar?${new URLSearchParams({ erro: "Seu acesso foi criado. Entre com o e-mail do convite e a senha que você escolheu.", email: invite.email })}`);
  redirect("/admin");
}
