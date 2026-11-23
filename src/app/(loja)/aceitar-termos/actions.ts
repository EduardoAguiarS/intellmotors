"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { acceptLegal } from "@/lib/legal-consent";
import { createServiceClient } from "@/lib/supabase/server";

const safeNext = (n: unknown) => {
  const s = String(n ?? "/");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
};

export async function acceptTerms(fd: FormData) {
  const next = safeNext(fd.get("next"));
  const user = await getUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next)}`);
  if (fd.get("accept") !== "on")
    redirect(`/aceitar-termos?next=${encodeURIComponent(next)}&erro=${encodeURIComponent("Para continuar, marque que leu e aceita os Termos e a Política.")}`);

  const { data: p } = await createServiceClient().from("profiles").select("legal_version").eq("id", user.id).maybeSingle();
  await acceptLegal(user.id, p?.legal_version ? "update" : "first_access", {
    marketing: fd.get("marketing") === "on" ? true : undefined, // só liga; desligar é em Minha conta
    userAgent: (await headers()).get("user-agent"),
  });
  redirect(next);
}
