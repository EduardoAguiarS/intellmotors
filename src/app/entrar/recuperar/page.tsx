import Link from "next/link";
import { requestPasswordReset } from "../actions";
import { Captcha } from "@/components/captcha";

export const metadata = { title: "Recuperar senha" };

export default async function RecuperarPage({ searchParams }: { searchParams: Promise<{ enviado?: string; erro?: string }> }) {
  const { enviado, erro } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <h1 className="font-display text-3xl font-bold">Esqueci a senha</h1>
      <p className="mt-1 text-sm text-muted">Digite o e-mail da sua conta. Enviamos um link para você criar uma senha nova.</p>

      {erro && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{erro}</p>}

      {enviado ? (
        <div className="mt-6 rounded-2xl bg-green/10 px-5 py-5 text-sm text-[#0f5132]">
          <b className="block text-base">📧 Confira seu e-mail</b>
          Se existir uma conta com esse e-mail, o link chega em alguns minutos. Olhe também o spam. O link vale por pouco tempo.
        </div>
      ) : (
        <form action={requestPasswordReset} className="mt-6 space-y-3">
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="voce@email.com"
            className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
          />
          <Captcha />
          <button className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600">Enviar link</button>
        </form>
      )}

      <Link href="/entrar" className="mt-6 text-center text-sm font-semibold text-muted hover:text-ink">← Voltar para entrar</Link>
    </main>
  );
}
