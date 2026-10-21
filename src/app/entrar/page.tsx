import { signInWithEmail, signInWithGoogle, signUpWithEmail } from "./actions";

type Props = { searchParams: Promise<{ erro?: string; ok?: string; next?: string; modo?: string }> };

export default async function EntrarPage({ searchParams }: Props) {
  const { erro, ok, next = "/", modo } = await searchParams;
  const cadastro = modo === "cadastro";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <h1 className="font-display text-3xl font-bold">{cadastro ? "Criar conta" : "Entrar"}</h1>
      <p className="mt-1 text-sm text-muted">
        {cadastro ? "Leva menos de um minuto." : "Bem-vindo de volta. Acesse sua conta para continuar."}
      </p>

      {erro && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{erro}</p>}
      {ok === "confirme" && (
        <p className="mt-4 rounded-xl bg-green/10 px-4 py-3 text-sm text-green">
          Enviamos um e-mail de confirmação. Abra o link para ativar a conta.
        </p>
      )}

      <form action={signInWithGoogle} className="mt-6">
        <input type="hidden" name="next" value={next} />
        <button className="w-full rounded-xl border border-line bg-white py-3 text-sm font-semibold hover:bg-line-2">
          <span className="mr-2 font-bold text-[#4285F4]">G</span>Continuar com Google
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-muted">
        <hr className="flex-1 border-line" />ou com e-mail<hr className="flex-1 border-line" />
      </div>

      <form action={cadastro ? signUpWithEmail : signInWithEmail} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        {cadastro && (
          <input name="full_name" required placeholder="Nome completo" className="w-full rounded-xl border border-line px-4 py-3 text-sm" />
        )}
        <input name="email" type="email" required placeholder="voce@email.com" className="w-full rounded-xl border border-line px-4 py-3 text-sm" />
        <input name="password" type="password" required minLength={8} placeholder="Senha (mín. 8)" className="w-full rounded-xl border border-line px-4 py-3 text-sm" />
        <button className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600">
          {cadastro ? "Criar conta" : "Entrar"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        {cadastro ? (
          <>Já tem conta? <a href="/entrar" className="font-semibold text-brand-700">Entrar</a></>
        ) : (
          <>Novo por aqui? <a href="/entrar?modo=cadastro" className="font-semibold text-brand-700">Criar conta grátis</a></>
        )}
      </p>
    </main>
  );
}
