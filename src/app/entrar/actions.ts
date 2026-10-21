"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { mergeAnonCart } from "@/lib/cart";

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function signInWithEmail(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) redirect(`/entrar?erro=${encodeURIComponent("E-mail ou senha inválidos")}&next=${encodeURIComponent(next)}`);
  await mergeAnonCart(data.user.id);
  redirect(next.startsWith("/") ? next : "/");
}

export async function signUpWithEmail(formData: FormData) {
  const supabase = await createClient();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const full_name = String(formData.get("full_name") ?? "");
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name }, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  if (error) redirect(`/entrar?erro=${encodeURIComponent(error.message)}`);
  redirect("/entrar?ok=confirme");
}

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  const next = String(formData.get("next") ?? "/");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect(`/entrar?erro=${encodeURIComponent("Não foi possível iniciar o login com Google")}`);
  redirect(data.url);
}
