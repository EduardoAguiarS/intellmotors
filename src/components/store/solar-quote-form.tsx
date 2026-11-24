"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { compressImage } from "@/lib/image-compress";
import { maskPhone } from "@/lib/validators";
import { formatCep } from "@/lib/cep";
import { waLink } from "@/lib/store";
import { askStore } from "@/lib/store-gate";
import { SOLAR_CUSTOMER_TYPES, questionsFor, type SolarCustomerType, type SolarQuestion } from "@/lib/solar";
import { createSolarQuote } from "@/app/(loja)/energia-solar/actions";
import { lookupCepAction } from "@/app/(loja)/checkout/actions";
import { useSiteContact } from "./site-contact";
import { CrossAreaCard } from "./cross-area";

const inputCls =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-[15px] outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15";
const lbl = "mb-1.5 mt-5 block text-[14px] font-semibold";
const pill = (on: boolean) =>
  `rounded-full border-[1.5px] px-4 py-2 text-[14px] transition ${on ? "border-brand bg-brand-50 font-semibold text-brand-700" : "border-line hover:border-[#c7c7cc]"}`;

/** Orçamento de energia solar (ROADMAP B1): sem login; perguntas mudam conforme o tipo de imóvel. */
export function SolarQuoteForm({
  questions, defaults, kit = null, initial,
}: {
  kit?: { id: string; name: string } | null;
  initial?: { type?: SolarCustomerType | null; value?: string | null };
  questions: SolarQuestion[];
  defaults: { name: string; whatsapp: string; email: string; city: string; state: string; cep: string };
}) {
  const contact = useSiteContact();
  const [type, setType] = useState<SolarCustomerType | null>(initial?.type ?? null);
  const [bill, setBill] = useState<File | null>(null);
  const [noBill, setNoBill] = useState(!!initial?.value);
  const [preparing, setPreparing] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; storeName: string; waText: string } | null>(null);
  const [pending, start] = useTransition();
  const shown = useMemo(() => questionsFor(questions, type), [questions, type]);

  // endereço da instalação pelo CEP: rua, bairro, cidade e UF vêm do ViaCEP; a pessoa digita só o número.
  // Se o CEP não for achado, os campos ficam em branco para preencher à mão.
  const [cep, setCep] = useState(defaults.cep ? formatCep(defaults.cep) : "");
  const [addr, setAddr] = useState({ street: "", district: "", city: defaults.city, state: defaults.state });
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "ok" | "notfound">("idle");
  const lastCep = useRef("");
  const numberRef = useRef<HTMLInputElement>(null);

  async function fillFromCep(value: string, focusNumber = true) {
    const f = formatCep(value);
    setCep(f);
    const d = f.replace(/\D/g, "");
    lastCep.current = d;
    if (d.length !== 8) return setCepStatus("idle");
    setCepStatus("loading");
    const info = await lookupCepAction(d).catch(() => null);
    if (lastCep.current !== d) return; // a pessoa já digitou outro CEP
    if (!info || !info.city) {
      setAddr((a) => ({ ...a, street: "", district: "" }));
      return setCepStatus("notfound");
    }
    setAddr({ street: info.street, district: info.district, city: info.city, state: info.state });
    setCepStatus("ok");
    if (focusNumber) numberRef.current?.focus();
  }

  useEffect(() => {
    if (defaults.cep && defaults.cep.replace(/\D/g, "").length === 8) void fillFromCep(defaults.cep, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setOne = (id: string, v: string) => setAnswers((a) => ({ ...a, [id]: [v] }));
  const toggle = (id: string, v: string) =>
    setAnswers((a) => {
      const cur = a[id] ?? [];
      return { ...a, [id]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
    });

  async function pickBill(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (f.type === "application/pdf") {
      if (f.size > 5 * 1024 * 1024) return setError("O PDF passa de 5 MB. Tente uma foto da conta.");
      return setBill(f);
    }
    if (!f.type.startsWith("image/")) return setError("Envie uma foto ou um PDF da conta de luz.");
    setPreparing(true);
    try {
      // conta de luz tem letras pequenas: reduz menos que as fotos comuns
      setBill(await compressImage(f, { maxSize: 2200, quality: 0.85 }));
    } finally {
      setPreparing(false);
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (contact?.multi && !contact.confirmed) return askStore(); // loja confirmada antes de enviar (A3)
    if (!type) return setError("Escolha o tipo de imóvel.");
    const fd = new FormData(e.currentTarget);
    fd.set("customer_type", type);
    fd.delete("bill_file");
    // junta rua, número e bairro no campo de endereço que o servidor já guarda
    const part = (k: string) => String(fd.get(k) ?? "").trim();
    const address = [[part("addr_street"), part("addr_number")].filter(Boolean).join(", "), part("addr_district")]
      .filter(Boolean)
      .join(" - ");
    ["addr_street", "addr_number", "addr_district"].forEach((k) => fd.delete(k));
    fd.set("address", address.slice(0, 300));
    if (bill && !noBill) fd.set("bill", bill, bill.name);
    for (const [id, vs] of Object.entries(answers)) {
      fd.delete(`q_${id}`);
      vs.forEach((v) => fd.append(`q_${id}`, v));
    }
    start(async () => {
      const r = await createSolarQuote(fd);
      if (r.ok) {
        setDone({ code: r.code, storeName: r.storeName, waText: r.waText });
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else setError(r.error);
    });
  }

  if (done) {
    return (
      <div className="rounded-[28px] bg-white p-8 text-center sm:p-12">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-green/10 text-[32px]">☀️</div>
        <h2 className="font-display mt-5 text-[28px] font-semibold">Pedido {done.code} enviado</h2>
        <p className="mx-auto mt-3 max-w-md text-[15px] text-muted">
          A equipe da <b className="text-ink">{done.storeName}</b> vai analisar a sua conta e responder pelo WhatsApp.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <a
            href={waLink(done.waText, contact?.whatsapp)}
            target="_blank"
            rel="noopener"
            className="rounded-full bg-[#25D366] px-6 py-3 text-[15px] font-semibold text-white transition hover:bg-[#1DA851]"
          >
            Quer agilizar? Chame no WhatsApp
          </a>
          <Link href="/energia-solar" className="rounded-full px-6 py-3 text-[15px] font-medium ring-1 ring-line transition hover:bg-white">
            Voltar
          </Link>
        </div>
        <CrossAreaCard to="mobilidade" lead="Enquanto isso, conheça também" className="mx-auto mt-8 max-w-md" />
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-[28px] bg-white p-6 sm:p-9">
      {kit && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-brand-50 px-4 py-3 text-[14px]">
          <span className="text-[22px]">☀️</span>
          <span>Kit escolhido: <b>{kit.name}</b></span>
          <input type="hidden" name="product_id" value={kit.id} />
        </div>
      )}

      {/* 1. tipo de imóvel */}
      <span className="block text-[14px] font-semibold">Onde vai ser a instalação?</span>
      <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SOLAR_CUSTOMER_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setType(t.id)}
            className={`flex flex-col items-center gap-1.5 rounded-2xl border-[1.5px] p-4 text-center transition ${
              type === t.id ? "border-brand bg-brand-50" : "border-line hover:border-[#c7c7cc]"
            }`}
          >
            <span className="text-[26px] leading-none">{t.icon}</span>
            <b className={`text-[14.5px] ${type === t.id ? "text-brand-700" : ""}`}>{t.label}</b>
          </button>
        ))}
      </div>

      {/* 2. conta de luz */}
      <span className={lbl}>Conta de luz</span>
      {!noBill ? (
        <div className="rounded-2xl border-[1.5px] border-dashed border-[#d3d7df] p-4">
          <label className="relative flex cursor-pointer items-center gap-3">
            <input
              type="file"
              name="bill_file"
              accept="image/*,application/pdf"
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(e) => void pickBill(e.target.files?.[0])}
            />
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-bg text-[22px]">📄</span>
            <span className="text-[14px]">
              {preparing ? (
                "Preparando a foto…"
              ) : bill ? (
                <>
                  <b>{bill.name}</b> <span className="text-muted">· toque para trocar</span>
                </>
              ) : (
                <>
                  <b>Envie uma foto ou o PDF da conta</b>
                  <span className="block text-[12.5px] text-muted">Com ela, o orçamento sai mais certo. Fica visível só para a equipe da loja.</span>
                </>
              )}
            </span>
          </label>
        </div>
      ) : (
        <div className="grid gap-x-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[13px] text-muted">Valor médio da conta (R$)</span>
            <input name="bill_value" inputMode="decimal" placeholder="Ex.: 450" defaultValue={initial?.value ?? ""} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1.5 mt-3 block text-[13px] text-muted sm:mt-0">ou consumo por mês (kWh)</span>
            <input name="bill_kwh" inputMode="numeric" placeholder="Ex.: 350" className={inputCls} />
          </label>
        </div>
      )}
      <button
        type="button"
        onClick={() => setNoBill((v) => !v)}
        className="mt-2 text-[13px] font-semibold text-brand-700 underline-offset-2 hover:underline"
      >
        {noBill ? "Prefiro enviar a foto da conta" : "Não tenho a conta agora: vou digitar o valor"}
      </button>

      {/* 3. perguntas do tipo de imóvel */}
      {type &&
        shown.map((q) => (
          <div key={q.id}>
            <span className={lbl}>
              {q.label} {!q.required && <span className="font-normal text-muted">(opcional)</span>}
            </span>
            {q.help && <p className="-mt-1 mb-2 text-[12.5px] text-muted">{q.help}</p>}
            {q.kind === "choice" && (
              <div className="flex flex-wrap gap-2">
                {q.options.map((o) => (
                  <button key={o} type="button" onClick={() => setOne(q.id, o)} className={pill((answers[q.id] ?? [])[0] === o)}>
                    {o}
                  </button>
                ))}
              </div>
            )}
            {q.kind === "multi" && (
              <div className="flex flex-wrap gap-2">
                {q.options.map((o) => (
                  <button key={o} type="button" onClick={() => toggle(q.id, o)} className={pill((answers[q.id] ?? []).includes(o))}>
                    {(answers[q.id] ?? []).includes(o) ? "✓ " : ""}
                    {o}
                  </button>
                ))}
              </div>
            )}
            {q.kind === "yes_no" && (
              <div className="flex gap-2">
                {[["sim", "Sim"], ["nao", "Não"]].map(([v, l]) => (
                  <button key={v} type="button" onClick={() => setOne(q.id, v)} className={pill((answers[q.id] ?? [])[0] === v)}>
                    {l}
                  </button>
                ))}
              </div>
            )}
            {q.kind === "number" && (
              <input
                inputMode="numeric"
                value={(answers[q.id] ?? [""])[0]}
                onChange={(e) => setOne(q.id, e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={`${inputCls} max-w-[160px]`}
              />
            )}
            {q.kind === "text" && (
              <textarea
                rows={3}
                maxLength={1000}
                value={(answers[q.id] ?? [""])[0]}
                onChange={(e) => setOne(q.id, e.target.value)}
                className={inputCls}
              />
            )}
          </div>
        ))}

      {/* 4. contato */}
      <div className="mt-8 border-t border-line-2 pt-2">
        <div className="grid gap-x-4 sm:grid-cols-2">
          <label className="block">
            <span className={lbl}>Seu nome</span>
            <input name="name" required maxLength={120} defaultValue={defaults.name} className={inputCls} />
          </label>
          <label className="block">
            <span className={lbl}>WhatsApp</span>
            <input
              name="whatsapp"
              required
              inputMode="tel"
              defaultValue={maskPhone(defaults.whatsapp)}
              onChange={(e) => (e.target.value = maskPhone(e.target.value))}
              placeholder="(18) 99999-9999"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className={lbl}>CEP da instalação <span className="font-normal text-muted">(opcional)</span></span>
            <input
              name="cep"
              inputMode="numeric"
              autoComplete="postal-code"
              value={cep}
              onChange={(e) => void fillFromCep(e.target.value)}
              placeholder="00000-000"
              className={inputCls}
            />
            {cepStatus === "loading" && <span className="mt-1 block text-[12.5px] text-muted">Buscando o endereço…</span>}
            {cepStatus === "notfound" && (
              <span className="mt-1 block text-[12.5px] text-muted">Não encontramos esse CEP. Preencha o endereço abaixo.</span>
            )}
          </label>
          <div className="grid grid-cols-[1fr_90px] gap-3">
            <label className="block">
              <span className={lbl}>Cidade da instalação</span>
              <input
                name="city"
                required
                maxLength={80}
                value={addr.city}
                onChange={(e) => setAddr((a) => ({ ...a, city: e.target.value }))}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className={lbl}>UF</span>
              <input
                name="state"
                maxLength={2}
                value={addr.state}
                onChange={(e) => setAddr((a) => ({ ...a, state: e.target.value.toUpperCase() }))}
                placeholder="SP"
                className={`${inputCls} uppercase`}
              />
            </label>
          </div>
        </div>
        <div className="grid gap-x-4 sm:grid-cols-[1fr_140px]">
          <label className="block">
            <span className={lbl}>Rua <span className="font-normal text-muted">(opcional)</span></span>
            <input
              name="addr_street"
              maxLength={200}
              value={addr.street}
              onChange={(e) => setAddr((a) => ({ ...a, street: e.target.value }))}
              placeholder="Rua, avenida ou estrada"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className={lbl}>Número</span>
            <input ref={numberRef} name="addr_number" maxLength={20} placeholder="Ex.: 120 ou s/n" className={inputCls} />
          </label>
        </div>
        <label className="block">
          <span className={lbl}>Bairro, sítio ou fazenda <span className="font-normal text-muted">(opcional)</span></span>
          <input
            name="addr_district"
            maxLength={120}
            value={addr.district}
            onChange={(e) => setAddr((a) => ({ ...a, district: e.target.value }))}
            className={inputCls}
          />
        </label>
        <label className="block">
          <span className={lbl}>E-mail <span className="font-normal text-muted">(opcional)</span></span>
          <input name="email" type="email" maxLength={200} defaultValue={defaults.email} className={inputCls} />
        </label>
        <label className="block">
          <span className={lbl}>Quer contar mais alguma coisa? <span className="font-normal text-muted">(opcional)</span></span>
          <textarea name="message" rows={3} maxLength={2000} className={inputCls} />
        </label>
      </div>

      {/* campo-isca contra robôs (pessoas não veem) */}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />

      <label className="mt-6 flex items-start gap-3 text-[14px]">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 accent-[var(--color-brand,#f60)]" />
        <span>
          Li e aceito a{" "}
          <Link href="/privacidade" target="_blank" className="font-semibold text-brand-700 underline">
            Política de Privacidade
          </Link>
          . Meus dados e a conta de luz serão usados só para este orçamento.
        </span>
      </label>

      {error && <p className="mt-5 rounded-xl bg-red/10 px-4 py-3 text-[14px] text-red">{error}</p>}

      <button
        disabled={pending || preparing}
        className="mt-6 w-full rounded-full bg-brand py-3.5 text-[16px] font-semibold text-on-brand transition hover:brightness-110 disabled:opacity-60"
      >
        {pending ? "Enviando…" : "Pedir orçamento"}
      </button>
      {contact?.multi && (
        <p className="mt-3 text-center text-[12.5px] text-muted">
          O pedido vai para a <b>{contact.name}</b>.
        </p>
      )}
    </form>
  );
}
