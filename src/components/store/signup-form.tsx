"use client";
import { useState, useTransition, type InputHTMLAttributes } from "react";
import { useRouter } from "next/navigation";
import { signUp, type SignUpInput } from "@/app/entrar/actions";
import { maskCpf, maskDate, maskPhone } from "@/lib/validators";
import { Captcha } from "@/components/captcha";

const inputCls = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";

export function SignupForm({ next }: { next: string }) {
  const router = useRouter();
  const [f, setF] = useState<Omit<SignUpInput, "next">>({
    full_name: "", cpf: "", birth: "", phone: "", phone_is_whatsapp: true, email: "", password: "", password2: "", accept_terms: false, marketing: false,
  });
  const [err, setErr] = useState<{ field?: string; text: string } | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const [captcha, setCaptcha] = useState(""); // prova do "Não sou um robô" (vazia quando a proteção está desligada)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  if (sent) {
    return (
      <div className="mt-6 rounded-2xl bg-green/10 px-5 py-5 text-sm text-[#0f5132]">
        <b className="block text-base">📧 Confirme seu e-mail</b>
        Enviamos um link para <b>{f.email}</b>. Abra o e-mail (olhe também o spam) e clique no link para ativar a conta.
      </div>
    );
  }

  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        setErr(null);
        start(async () => {
          const r = await signUp({ ...f, next, captcha });
          if (!r.ok) return setErr({ field: r.field, text: r.error });
          if (r.loggedIn) {
            router.push(r.next);
            router.refresh();
          } else setSent(true);
        });
      }}
    >
      <Input label="Nome completo" bad={err?.field === "full_name"} value={f.full_name} onChange={(v) => set("full_name", v)} autoComplete="name" required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="CPF" bad={err?.field === "cpf"} value={f.cpf} onChange={(v) => set("cpf", maskCpf(v))} inputMode="numeric" placeholder="000.000.000-00" required />
        <Input label="Data de nascimento" bad={err?.field === "birth"} value={f.birth} onChange={(v) => set("birth", maskDate(v))} inputMode="numeric" placeholder="dd/mm/aaaa" autoComplete="bday" required />
      </div>
      <div>
        <Input label="Telefone" bad={err?.field === "phone"} value={f.phone} onChange={(v) => set("phone", maskPhone(v))} inputMode="tel" placeholder="(18) 99999-0000" autoComplete="tel" required />
        <label className="mt-2 flex items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={f.phone_is_whatsapp} onChange={(e) => set("phone_is_whatsapp", e.target.checked)} className="h-4 w-4 accent-brand" />
          Este número é WhatsApp
        </label>
      </div>
      <Input label="E-mail" bad={err?.field === "email"} type="email" value={f.email} onChange={(v) => set("email", v)} autoComplete="email" required />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Senha" bad={err?.field === "password"} type="password" value={f.password} onChange={(v) => set("password", v)} autoComplete="new-password" placeholder="mín. 8 caracteres" required />
        <Input label="Confirmar senha" bad={err?.field === "password2"} type="password" value={f.password2} onChange={(v) => set("password2", v)} autoComplete="new-password" required />
      </div>
      {/* aceite obrigatório e ofertas opcional, desmarcada (ROADMAP F1) */}
      <label className={`flex items-start gap-2 text-sm ${err?.field === "accept_terms" ? "text-red" : "text-ink-2"}`}>
        <input type="checkbox" checked={f.accept_terms} onChange={(e) => set("accept_terms", e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
        <span>
          Li e aceito os <a href="/termos" target="_blank" className="font-semibold text-brand-700 underline">Termos de uso</a> e a{" "}
          <a href="/privacidade" target="_blank" className="font-semibold text-brand-700 underline">Política de privacidade</a>.
        </span>
      </label>
      <label className="flex items-start gap-2 text-sm text-ink-2">
        <input type="checkbox" checked={f.marketing} onChange={(e) => set("marketing", e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
        <span>Quero receber ofertas e novidades por WhatsApp e e-mail <span className="text-muted">(opcional)</span>.</span>
      </label>
      <p className="text-xs text-muted">CPF e nascimento são exigidos pelo Mercado Pago e para emitir a garantia. Usamos o telefone só para falar sobre seus pedidos.</p>
      <Captcha onToken={setCaptcha} />
      {err && <p className="rounded-xl bg-red/10 px-4 py-3 text-sm text-red">{err.text}</p>}
      <button disabled={pending} className="w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
        {pending ? "Criando conta…" : "Criar conta"}
      </button>
    </form>
  );
}

function Input({
  label, value, onChange, bad, ...rest
}: { label: string; value: string; onChange: (v: string) => void; bad?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">{label}</span>
      <input {...rest} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} ${bad ? "border-red" : ""}`} />
    </label>
  );
}
