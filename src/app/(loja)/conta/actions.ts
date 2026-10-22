"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { digits, isValidCpf, isValidPhone, parseBirth } from "@/lib/validators";

function back(kind: "ok" | "erro", msg: string): never {
  redirect(`/conta?${kind}=${encodeURIComponent(msg)}#dados`);
}

export async function saveProfile(fd: FormData) {
  const user = await getUser();
  if (!user) redirect("/entrar?next=/conta");
  const t = (k: string) => String(fd.get(k) ?? "").trim();

  const name = t("full_name").replace(/\s+/g, " ");
  if (name.split(" ").length < 2) back("erro", "Digite seu nome completo (nome e sobrenome).");
  if (t("whatsapp") && !isValidPhone(t("whatsapp"))) back("erro", "Telefone inválido. Use DDD + número.");
  if (t("cpf") && !isValidCpf(t("cpf"))) back("erro", "CPF inválido.");
  const birth = t("birth") ? parseBirth(t("birth")) : null;
  if (t("birth") && !birth) back("erro", "Data de nascimento inválida. Use dd/mm/aaaa.");
  const cep = digits(t("cep"));
  if (cep && cep.length !== 8) back("erro", "CEP precisa ter 8 números.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: name,
      whatsapp: digits(t("whatsapp")) || null,
      phone_is_whatsapp: fd.get("phone_is_whatsapp") === "on",
      cpf: digits(t("cpf")) || null,
      birth_date: birth,
      cep: cep || null,
      street: t("street") || null,
      number: t("number") || null,
      complement: t("complement") || null,
      district: t("district") || null,
      city: t("city") || null,
      state: t("state").toUpperCase().slice(0, 2) || null,
    })
    .eq("id", user.id);
  if (error) back("erro", error.code === "23505" ? "Este CPF já está em outra conta." : "Não foi possível salvar. Tente de novo.");

  revalidatePath("/", "layout");
  back("ok", "Dados salvos.");
}
