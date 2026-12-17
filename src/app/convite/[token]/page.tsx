import Link from "next/link";
import { getStaff, getUser } from "@/lib/auth";
import { allAuthUsers } from "@/lib/customers";
import { findInvite, inviteState } from "@/lib/invites";
import { signInWithGoogle } from "@/app/entrar/actions";
import { BrandLogo } from "@/components/brand";
import { Captcha } from "@/components/captcha";
import { acceptWithCurrentAccount, createAccountAndAccept } from "./actions";

export const metadata = { title: "Convite para a equipe", robots: { index: false, follow: false } };

const inputCls = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15";
const primaryBtn = "w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600";
const ghostBtn = "flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-white py-3 text-sm font-semibold hover:bg-bg";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <Link href="/" aria-label="Intellsolar Motors, página inicial" className="mb-8 self-start">
        <BrandLogo size="lg" priority />
      </Link>
      {children}
    </main>
  );
}

function Problem({ title, text }: { title: string; text: string }) {
  return (
    <Shell>
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-muted">{text}</p>
      <Link href="/" className="mt-6 text-sm font-semibold text-brand-700">Ir para a loja →</Link>
    </Shell>
  );
}

export default async function ConvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ erro?: string }>;
}) {
  const { token } = await params;
  const { erro } = await searchParams;
  const invite = await findInvite(token);

  if (!invite) return <Problem title="Convite não encontrado" text="Confira se o link foi copiado inteiro. Se continuar, peça um link novo a quem te convidou." />;

  const state = inviteState(invite);
  if (state === "accepted") {
    const staff = await getStaff();
    return staff ? (
      <Shell>
        <h1 className="font-display text-2xl font-bold">Você já está na equipe</h1>
        <p className="mt-2 text-sm text-muted">Este convite já foi usado.</p>
        <Link href="/admin" className={`${primaryBtn} mt-6 block text-center`}>Abrir o painel</Link>
      </Shell>
    ) : (
      <Problem title="Convite já usado" text="Este link já foi usado. Se for você, entre com o e-mail do convite. Se não, peça um link novo a quem te convidou." />
    );
  }
  if (state !== "valid")
    return <Problem title="Convite expirado" text="Este link venceu ou foi cancelado. Peça um link novo a quem te convidou (no painel, em Equipe → Gerar link novo)." />;

  const here = `/convite/${token}`;
  const user = await getUser();
  const sameEmail = !!user && (user.email ?? "").toLowerCase() === invite.email;
  const hasAccount = !user && (await allAuthUsers()).some((u) => u.email?.toLowerCase() === invite.email);
  const firstName = invite.display_name.split(/\s+/)[0];
  // mesmo critério da tela /entrar: o botão do Google só aparece com o Google configurado no Supabase
  const googleOn = process.env.NEXT_PUBLIC_GOOGLE_AUTH === "on";

  const googleButton = (label: string) => !googleOn ? null : (
    <form action={signInWithGoogle}>
      <input type="hidden" name="next" value={here} />
      <button className={ghostBtn}>
        <span aria-hidden>G</span> {label}
      </button>
    </form>
  );

  return (
    <Shell>
      <p className="text-sm font-semibold text-blue-700">Convite para a equipe</p>
      <h1 className="font-display mt-1 text-3xl font-bold">Oi, {firstName}!</h1>
      <p className="mt-2 text-sm text-ink-2">
        Você foi convidado(a) para o painel da Intellsolar Motors como <b>{invite.role?.name ?? "operador"}</b>.
      </p>
      <p className="mt-1 text-xs text-muted">Convite para {invite.email}</p>

      {erro && <p className="mt-4 rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{erro}</p>}

      {/* 1) logado com o e-mail certo */}
      {sameEmail && (
        <form action={acceptWithCurrentAccount.bind(null, token)} className="mt-6">
          <button className={primaryBtn}>Entrar na equipe</button>
        </form>
      )}

      {/* 2) logado com outro e-mail */}
      {user && !sameEmail && (
        <div className="mt-6 rounded-2xl bg-amber/10 px-5 py-4 text-sm text-[#6b4300]">
          Você está conectado como <b>{user.email}</b>, mas o convite é para <b>{invite.email}</b>.
          <form action={`/auth/sair?next=${encodeURIComponent(here)}`} method="post" className="mt-3">
            <button className="font-semibold underline">Sair e voltar ao convite</button>
          </form>
        </div>
      )}

      {/* 3) não logado, já tem conta com esse e-mail */}
      {!user && hasAccount && (
        <div className="mt-6 space-y-3">
          <p className="text-sm text-muted">Você já tem conta na loja com esse e-mail. Entre com ela para aceitar:</p>
          <Link href={`/entrar?next=${encodeURIComponent(here)}`} className={`${primaryBtn} block text-center`}>
            Entrar com e-mail e senha
          </Link>
          {googleButton("Entrar com o Google")}
        </div>
      )}

      {/* 4) não logado, ainda não tem conta */}
      {!user && !hasAccount && (
        <>
          <form action={createAccountAndAccept.bind(null, token)} className="mt-6 space-y-3">
            <input name="full_name" required defaultValue={invite.display_name.replace(/\s*\(.*\)\s*$/, "")} autoComplete="name" placeholder="Seu nome completo" className={inputCls} />
            <input value={invite.email} readOnly aria-label="E-mail" className={`${inputCls} bg-bg text-muted`} />
            <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Crie uma senha (mín. 8, letras e números)" className={inputCls} />
            <input name="password2" type="password" required minLength={8} autoComplete="new-password" placeholder="Repita a senha" className={inputCls} />
            <Captcha />
            <button className={primaryBtn}>Criar acesso e entrar</button>
          </form>
          {googleOn && (
            <>
              <div className="my-4 flex items-center gap-3 text-xs text-muted">
                <span className="h-px flex-1 bg-line" /> ou <span className="h-px flex-1 bg-line" />
              </div>
              {googleButton(`Continuar com o Google (${invite.email})`)}
              <p className="mt-2 text-xs text-muted">No Google, escolha a conta {invite.email}. Outra conta não aceita o convite.</p>
            </>
          )}
        </>
      )}
    </Shell>
  );
}
