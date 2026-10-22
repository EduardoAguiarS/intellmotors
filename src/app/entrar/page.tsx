import Link from "next/link";
import { signInWithEmail, signInWithGoogle } from "./actions";
import { SignupForm } from "@/components/store/signup-form";

type Props = { searchParams: Promise<{ erro?: string; ok?: string; next?: string; modo?: string }> };

const inputCls = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";

export default async function EntrarPage({ searchParams }: Props) {
  const { erro, ok, next = "/", modo } = await searchParams;
  const cadastro = modo === "cadastro";
  const googleOn = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "on";
  const q = (m?: string) => `/entrar?${new URLSearchParams({ ...(m ? { modo: m } : {}), ...(next !== "/" ? { next } : {}) })}`;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <Link href="/" className="font-display mb-8 flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-[#ffb45c] text-lg text-white">⚡</span>
        <span>Intell<span className="text-brand">Motors</span></span>
      </Link>

      <div className="flex rounded-full border border-line bg-white p-1 text-sm font-semibold">
        <Link href={q()} className={`flex-1 rounded-full py-2 text-center ${!cadastro ? "bg-ink text-white" : "text-muted"}`}>Entrar</Link>
        <Link href={q("cadastro")} className={`flex-1 rounded-full py-2 text-center ${cadastro ? "bg-ink text-white" : "text-muted"}`}>Criar conta</Link>
      </div>

      <h1 className="font-display mt-6 text-3xl font-bold">{cadastro ? "Criar conta" : "Entrar"}</h1>
      <p className="mt-1 text-sm text-muted">
        {cadastro ? "Com os dados salvos, a próxima compra sai em poucos cliques." : "Bem-vindo de volta. Acesse sua conta para continuar."}
      </p>

      {erro && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{erro}</p>}
      {ok === "confirme" && (
        <p className="mt-4 rounded-xl bg-green/10 px-4 py-3 text-sm text-green">Enviamos um e-mail de confirmação. Abra o link para ativar a conta.</p>
      )}

      {/* só aparece com o Google configurado no Supabase (NEXT_PUBLIC_GOOGLE_AUTH=on) */}
      {googleOn && (
        <>
          <form action={signInWithGoogle} className="mt-6">
            <input type="hidden" name="next" value={next} />
            <button className="w-full rounded-xl border border-line bg-white py-3 text-sm font-semibold hover:bg-line-2">
              <span className="mr-2 font-bold text-[#4285F4]">G</span>
              {cadastro ? "Criar conta com Google" : "Continuar com Google"}
            </button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs text-muted">
            <hr className="flex-1 border-line" />ou com e-mail<hr className="flex-1 border-line" />
          </div>
        </>
      )}
      {!googleOn && <div className="mt-6" />}

      {cadastro ? (
        <SignupForm next={next} />
      ) : (
        <form action={signInWithEmail} className="space-y-3">
          <input type="hidden" name="next" value={next} />
          <input name="email" type="email" required placeholder="voce@email.com" autoComplete="email" className={inputCls} />
          <input name="password" type="password" required placeholder="Senha" autoComplete="current-password" className={inputCls} />
          <div className="text-right">
            <Link href="/entrar/recuperar" className="text-[13px] font-semibold text-brand-700">Esqueci a senha</Link>
          </div>
          <button className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600">Entrar</button>
        </form>
      )}

      <p className="mt-5 text-center text-sm text-muted">
        {cadastro ? (
          <>Já tem conta? <Link href={q()} className="font-semibold text-brand-700">Entrar</Link></>
        ) : (
          <>Novo por aqui? <Link href={q("cadastro")} className="font-semibold text-brand-700">Criar conta grátis</Link></>
        )}
      </p>
    </main>
  );
}
