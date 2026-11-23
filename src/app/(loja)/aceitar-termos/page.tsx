import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { LEGAL_VERSION } from "@/lib/legal-version";
import { acceptTerms } from "./actions";

/*
 * Aceite dos Termos de uso e da Política de privacidade (ROADMAP F1). Aparece ao entrar e antes do checkout para quem
 * ainda não aceitou a versão vigente: login com Google pela primeira vez, clientes antigos ou versão nova dos textos.
 */

export const metadata = { title: "Termos de uso e privacidade" };

const safeNext = (n?: string) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/");

export default async function AceitarTermosPage({ searchParams }: { searchParams: Promise<{ next?: string; erro?: string }> }) {
  const { next: rawNext, erro } = await searchParams;
  const next = safeNext(rawNext);
  const user = await getUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(next)}`);

  const { data: p } = await createServiceClient()
    .from("profiles")
    .select("legal_version, marketing_opt_in")
    .eq("id", user.id)
    .maybeSingle();
  if (p?.legal_version === LEGAL_VERSION) redirect(next);
  const atualizacao = !!p?.legal_version;
  const link = "font-semibold text-brand-700 underline";

  return (
    <div className="mx-auto max-w-[560px] px-6 py-10">
      <h1 className="font-display text-[clamp(26px,3vw,34px)] font-semibold leading-tight">
        {atualizacao ? "Atualizamos nossos termos" : "Antes de continuar"}
      </h1>
      <p className="mt-2 text-[15px] text-muted">
        {atualizacao
          ? "Os Termos de uso e a Política de privacidade mudaram. Leia e aceite a nova versão para continuar."
          : "Para usar a sua conta, leia e aceite os Termos de uso e a Política de privacidade."}
      </p>

      {erro && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{erro}</p>}

      <form action={acceptTerms} className="mt-6 space-y-4 rounded-[28px] bg-white p-6">
        <input type="hidden" name="next" value={next} />
        <label className="flex items-start gap-3 text-sm text-ink-2">
          <input type="checkbox" name="accept" required className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
          <span>
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className={link}>Termos de uso</Link> e a{" "}
            <Link href="/privacidade" target="_blank" className={link}>Política de privacidade</Link>.
          </span>
        </label>
        {!p?.marketing_opt_in && (
          <label className="flex items-start gap-3 text-sm text-ink-2">
            <input type="checkbox" name="marketing" className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
            <span>
              Quero receber ofertas e novidades por WhatsApp e e-mail.{" "}
              <span className="text-muted">Opcional; dá para mudar quando quiser em Minha conta.</span>
            </span>
          </label>
        )}
        <button className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600">Aceitar e continuar</button>
      </form>
    </div>
  );
}
