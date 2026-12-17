import { redirect } from "next/navigation";
import { getStaff, getUser } from "@/lib/auth";
import { BrandLogo } from "@/components/brand";
import { Captcha } from "@/components/captcha";
import { signInWithGoogle } from "@/app/entrar/actions";

/*
 * Login do painel. Fica dentro de /admin para o app instalado (PWA) nunca sair do painel.
 * O formulário envia para /admin/sessao (rota com recarga completa; ver o comentário lá).
 * O login da loja continua em /entrar.
 */

export const metadata = { title: "Entrar no painel", robots: { index: false, follow: false } };

const inputCls =
  "w-full rounded-xl border border-line bg-white px-4 py-3 text-[15px] outline-none transition focus:border-blue focus:ring-4 focus:ring-blue/15";

type SP = { erro?: string; next?: string; email?: string; sem_acesso?: string };

export default async function PainelEntrarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { erro, next = "/admin", email = "", sem_acesso } = await searchParams;
  const [user, staff] = await Promise.all([getUser(), getStaff()]);
  if (staff) redirect(next.startsWith("/admin") && !next.startsWith("/admin/entrar") ? next : "/admin");

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-sm flex-col justify-center px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(24px+env(safe-area-inset-top))]">
      {/* self-start: sem isso a coluna estica a logo na largura toda */}
      <div className="self-start">
        <BrandLogo size="lg" priority />
      </div>
      <h1 className="font-display mt-8 text-[28px] font-bold leading-tight">Painel da equipe</h1>
      <p className="mt-1 text-sm text-muted">Pedidos, estoque e atendimento da loja.</p>

      {/* logado com uma conta que não é da equipe */}
      {user && !staff && (
        <div className="mt-6 rounded-2xl bg-amber/10 px-4 py-3.5 text-sm text-[#6b4300]">
          {sem_acesso ? "A conta " : "Você está conectado como "}
          <b>{user.email}</b>
          {sem_acesso ? " não tem acesso ao painel." : ", que não tem acesso ao painel."} Entre com a conta da equipe.
          <form action="/admin/sair" method="post" className="mt-2">
            <button className="font-semibold underline">Sair desta conta</button>
          </form>
        </div>
      )}

      {erro && <p className="mt-6 rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{erro}</p>}

      {!user && (
        <form action="/admin/sessao" method="post" className="mt-6 space-y-3">
          <input type="hidden" name="next" value={next} />
          <input name="email" type="email" required defaultValue={email} placeholder="seu@email.com" autoComplete="username" className={inputCls} />
          <input name="password" type="password" required placeholder="Senha" autoComplete="current-password" className={inputCls} />
          <Captcha />
          <button className="min-h-12 w-full rounded-xl bg-blue-600 py-3 text-[15px] font-semibold text-white transition hover:bg-blue-700">
            Entrar no painel
          </button>
        </form>
      )}

      {/* Google: para quem entrou na equipe com conta Google (no app instalado, e-mail e senha é o caminho mais estável) */}
      {!user && process.env.NEXT_PUBLIC_GOOGLE_AUTH === "on" && (
        <form action={signInWithGoogle} className="mt-3">
          <input type="hidden" name="next" value={next} />
          <button className="min-h-12 w-full rounded-xl border border-line bg-white py-3 text-[15px] font-semibold hover:bg-bg">
            <span className="mr-2 font-bold text-[#4285F4]">G</span>Entrar com Google
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-[13px] text-muted">
        Esqueceu a senha?{" "}
        <a href="/entrar/recuperar" className="font-semibold text-blue-700">
          Criar uma nova
        </a>
        <span className="mt-1 block text-xs">Recebeu um convite? Use o link do convite para criar seu acesso.</span>
      </p>
    </main>
  );
}
