import Link from "next/link";
import { getUser } from "@/lib/auth";
import { updatePassword } from "../actions";

export const metadata = { title: "Nova senha" };

const inputCls = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15";

/** Chega aqui pelo link do e-mail de recuperação (o /auth/callback já abriu a sessão). */
export default async function NovaSenhaPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  const user = await getUser();

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <h1 className="font-display text-3xl font-bold">Criar senha nova</h1>
      {user ? (
        <>
          <p className="mt-1 text-sm text-muted">Conta: {user.email}</p>
          {erro && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{erro}</p>}
          <form action={updatePassword} className="mt-6 space-y-3">
            <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Nova senha (mín. 8)" className={inputCls} />
            <input name="password2" type="password" required minLength={8} autoComplete="new-password" placeholder="Repita a nova senha" className={inputCls} />
            <button className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600">Salvar senha</button>
          </form>
        </>
      ) : (
        <div className="mt-4 rounded-2xl bg-amber/10 px-5 py-4 text-sm text-[#6b4300]">
          Este link expirou ou já foi usado.{" "}
          <Link href="/entrar/recuperar" className="font-semibold underline">Pedir um novo link</Link>
        </div>
      )}
    </main>
  );
}
