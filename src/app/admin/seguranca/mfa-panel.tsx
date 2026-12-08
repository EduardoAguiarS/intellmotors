"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Card, btn, inputCls } from "@/components/admin/ui";

type State = { loading: true } | { loading: false; verifiedId: string | null; aal2: boolean };

/** Ativar, confirmar e desativar a verificação em duas etapas (TOTP do Supabase Auth). */
export function MfaPanel({ required, reason }: { required: boolean; reason: "verificar" | "ativar" | null }) {
  const router = useRouter();
  const [st, setSt] = useState<State>({ loading: true });
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const sb = createClient();
    const [{ data: f }, { data: aal }] = await Promise.all([sb.auth.mfa.listFactors(), sb.auth.mfa.getAuthenticatorAssuranceLevel()]);
    setSt({ loading: false, verifiedId: f?.totp?.[0]?.id ?? null, aal2: aal?.currentLevel === "aal2" });
  }
  useEffect(() => {
    void load();
  }, []);

  async function start() {
    setBusy(true);
    setMsg(null);
    const sb = createClient();
    const { data: f } = await sb.auth.mfa.listFactors();
    for (const x of f?.all ?? []) if (x.status !== "verified") await sb.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Painel Intell ${Date.now()}` });
    setBusy(false);
    if (error || !data) return setMsg("Não deu para começar. Tente de novo.");
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirm(factorId: string) {
    if (!/^\d{6}$/.test(code)) return setMsg("Digite os 6 números do aplicativo.");
    setBusy(true);
    setMsg(null);
    const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (error) return setMsg("Código inválido ou vencido. Confira se o horário do celular está certo e use o código novo.");
    router.replace("/admin");
    router.refresh();
  }

  async function disable(factorId: string) {
    setBusy(true);
    const { error } = await createClient().auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (error) return setMsg("Não deu para desativar. Entre de novo e tente outra vez.");
    setEnroll(null);
    await load();
    router.refresh();
  }

  const codeInput = (
    <input
      value={code}
      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
      className={`${inputCls} w-40 text-center text-lg tracking-[0.3em]`}
      aria-label="Código de 6 números"
    />
  );

  return (
    <Card className="max-w-[560px] p-5 sm:p-7">
      {reason === "ativar" && required && (
        <p className="mb-4 rounded-xl bg-amber/10 px-3.5 py-2.5 text-[13.5px] text-[#6b4300]">
          Para o seu cargo, a verificação em duas etapas é obrigatória. Ative para continuar no painel.
        </p>
      )}
      {st.loading ? (
        <p className="text-sm text-muted">Verificando…</p>
      ) : st.verifiedId && !st.aal2 ? (
        <div className="space-y-3">
          <p className="text-[14px]">Abra o aplicativo autenticador e digite o código de 6 números do <b>Painel Intell</b>.</p>
          <div className="flex flex-wrap items-center gap-2">
            {codeInput}
            <button type="button" disabled={busy} onClick={() => confirm(st.verifiedId!)} className={btn("primary")}>Confirmar</button>
          </div>
        </div>
      ) : st.verifiedId ? (
        <div className="space-y-3">
          <p className="text-[14px]">✅ A verificação em duas etapas está <b>ativa</b> no seu usuário.</p>
          {!required && (
            <button type="button" disabled={busy} onClick={() => disable(st.verifiedId!)} className={btn("default", "sm")}>Desativar</button>
          )}
        </div>
      ) : !enroll ? (
        <div className="space-y-3 text-[14px]">
          <p>Com ela ativa, quem descobrir a sua senha não entra no painel sem o seu celular.</p>
          <button type="button" disabled={busy} onClick={start} className={btn("primary")}>Ativar agora</button>
        </div>
      ) : (
        <ol className="space-y-4 text-[14px]">
          <li>
            <b>1.</b> Instale no celular um aplicativo autenticador (Google Authenticator ou Microsoft Authenticator).
          </li>
          <li>
            <b>2.</b> No aplicativo, toque em <b>+</b> e leia este código:
            {/* eslint-disable-next-line @next/next/no-img-element -- QR gerado pelo Supabase (data URI) */}
            <img src={enroll.qr} alt="QR code da verificação em duas etapas" className="mt-2 h-44 w-44 rounded-lg bg-white p-2 ring-1 ring-line" />
            <span className="mt-1 block text-xs text-muted">
              Sem câmera? Digite a chave: <code className="break-all">{enroll.secret}</code>
            </span>
          </li>
          <li>
            <b>3.</b> Digite o código de 6 números que aparece no aplicativo:
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {codeInput}
              <button type="button" disabled={busy} onClick={() => confirm(enroll.id)} className={btn("primary")}>Ativar</button>
            </div>
          </li>
        </ol>
      )}
      {msg && <p className="mt-3 text-[13px] font-semibold text-red">{msg}</p>}
    </Card>
  );
}
