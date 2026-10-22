"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CardPayment, initMercadoPago } from "@mercadopago/sdk-react";
import { createClient } from "@/lib/supabase/client";
import { brl } from "@/lib/format";
import { getOrderStatus } from "@/app/(loja)/pedido/[id]/actions";

type Pix = { qr_code: string; qr_code_base64: string | null; ticket_url: string | null };
type FnResult =
  | { ok: true; status: "pending" | "approved" | "rejected" | "cancelled" | "refunded"; status_detail?: string | null; pix?: Pix | null }
  | { ok: false; error: string };

const ERRORS: Record<string, string> = {
  not_authenticated: "Sua sessão expirou. Entre de novo para pagar.",
  order_not_payable: "Este pedido não está mais aguardando pagamento.",
  order_expired: "O prazo de reserva deste pedido acabou. Monte o carrinho de novo.",
  invalid_installments: "Número de parcelas não permitido para este pedido.",
  bad_card: "Não conseguimos ler os dados do cartão. Tente de novo.",
  mp_error: "O Mercado Pago não aceitou a solicitação. Confira os dados e tente de novo.",
};

let mpInitialized = false;
function initMp() {
  const key = process.env.NEXT_PUBLIC_MP_PUBLIC_KEY;
  if (!mpInitialized && key) {
    initMercadoPago(key, { locale: "pt-BR" });
    mpInitialized = true;
  }
  return !!key;
}

async function createPayment(body: Record<string, unknown>): Promise<FnResult> {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("mp-create-payment", { body });
  if (error) {
    let code = "network";
    try {
      const ctx = (error as { context?: Response }).context;
      const j = ctx ? await ctx.json() : null;
      if (j?.error) code = j.error;
    } catch {
      /* resposta sem corpo */
    }
    return { ok: false, error: code };
  }
  return data as FnResult;
}

/** Consulta o status a cada 4 s e recarrega a página quando o pedido sai de "aguardando". */
function useWatchPaid(orderId: string, active: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(async () => {
      const s = await getOrderStatus(orderId);
      if (s && s !== "awaiting_payment") {
        clearInterval(t);
        router.refresh();
      }
    }, 4000);
    return () => clearInterval(t);
  }, [orderId, active, router]);
}

/** Relógio regressivo. Só começa no navegador (o servidor desenha "--:--"), para não dar erro de hydration. */
function useCountdown(until: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!until || now === null) return { expired: false, label: "--:--" };
  const s = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  return { expired: s === 0, label: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` };
}

/* ---------------- Pix ---------------- */

export function PixPayment({ orderId, totalCents, reservedUntil, initialPix }: { orderId: string; totalCents: number; reservedUntil: string | null; initialPix: Pix | null }) {
  const [pix, setPix] = useState<Pix | null>(initialPix);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const started = useRef(false);
  const { expired, label } = useCountdown(reservedUntil);
  const router = useRouter();
  useWatchPaid(orderId, !!pix && !expired);

  // Plano B se o webhook atrasar ou falhar: a cada 15 s pede para a função consultar o Mercado Pago.
  useEffect(() => {
    if (!pix || expired) return;
    const t = setInterval(async () => {
      const r = await createPayment({ order_id: orderId, method: "pix" });
      if ((r.ok && r.status !== "pending") || (!r.ok && r.error === "order_not_payable")) {
        clearInterval(t);
        router.refresh();
      }
    }, 15000);
    return () => clearInterval(t);
  }, [pix, expired, orderId, router]);

  const generate = useCallback(async () => {
    setError(null);
    const r = await createPayment({ order_id: orderId, method: "pix" });
    if (!r.ok) return setError(ERRORS[r.error] ?? "Não foi possível gerar o Pix. Tente de novo.");
    if (r.pix) setPix(r.pix);
  }, [orderId]);

  useEffect(() => {
    if (!pix && !started.current) {
      started.current = true;
      void generate();
    }
  }, [pix, generate]);

  if (expired) {
    return <p className="rounded-2xl bg-red/10 p-4 text-sm text-[#7a1f23]">O prazo deste Pix acabou e a reserva foi liberada. Monte o carrinho de novo para comprar.</p>;
  }

  return (
    <div className="rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b>Pague {brl(totalCents)} com Pix</b>
        <span className="rounded-full bg-amber/10 px-3 py-1 text-xs font-semibold text-amber">⏳ expira em {label}</span>
      </div>

      {!pix && !error && <p className="mt-4 text-sm text-muted">Gerando QR Code…</p>}
      {error && (
        <div className="mt-4 text-sm text-red">
          {error}{" "}
          <button type="button" onClick={generate} className="font-semibold underline">Tentar de novo</button>
        </div>
      )}

      {pix && (
        <div className="mt-4 grid items-center gap-5 sm:grid-cols-[200px_1fr]">
          {pix.qr_code_base64 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`data:image/png;base64,${pix.qr_code_base64}`} alt="QR Code do Pix" className="w-full max-w-[200px] rounded-xl border border-line" />
          ) : (
            <span />
          )}
          <div className="space-y-3 text-sm">
            <ol className="list-decimal space-y-1 pl-4 text-ink-2">
              <li>Abra o app do seu banco e escolha <b>Pix → Ler QR Code</b> ou <b>Pix Copia e Cola</b>.</li>
              <li>Confira o valor de <b>{brl(totalCents)}</b> e confirme.</li>
              <li>Esta página atualiza sozinha quando o pagamento cair.</li>
            </ol>
            <div className="flex gap-2">
              <input readOnly value={pix.qr_code} onFocus={(e) => e.currentTarget.select()} className="w-full min-w-0 rounded-xl border border-line bg-bg px-3 py-2 font-mono text-xs" />
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(pix.qr_code);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2500);
                }}
                className="shrink-0 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white"
              >
                {copied ? "Copiado ✓" : "Copiar"}
              </button>
            </div>
            {pix.ticket_url && (
              <a href={pix.ticket_url} target="_blank" rel="noopener" className="inline-block text-[13px] font-semibold text-brand-700 underline">
                Abrir o Pix no Mercado Pago ↗
              </a>
            )}
            <p className="flex items-center gap-2 text-xs text-muted">
              <span className="h-2 w-2 animate-pulse rounded-full bg-green" /> Aguardando pagamento…
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Cartão ---------------- */

export function CardPaymentForm({
  orderId, totalCents, maxInstallments, email, holder,
}: {
  orderId: string;
  totalCents: number;
  maxInstallments: number;
  email: string | null;
  holder: { name: string | null; cpf: string | null };
}) {
  const [msg, setMsg] = useState<{ tone: "bad" | "wait"; text: string } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [ready, setReady] = useState(false);
  // titular do cartão: "sim" reaproveita o CPF do cadastro; "não" deixa em branco para os dados de quem é dono do cartão
  const [isHolder, setIsHolder] = useState(true);
  const cpf = holder.cpf?.replace(/\D/g, "") || null;
  const hasKey = initMp();
  useWatchPaid(orderId, processing);

  if (!hasKey) {
    return <p className="rounded-2xl bg-red/10 p-4 text-sm text-red">Falta configurar NEXT_PUBLIC_MP_PUBLIC_KEY no .env.local.</p>;
  }

  return (
    <div className="rounded-2xl border border-line p-5">
      <b>Pague {brl(totalCents)} no cartão de crédito</b>

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">Você é o titular do cartão?</legend>
        <div className="mt-2 flex gap-2">
          {[
            { v: true, label: "Sim, o cartão é meu" },
            { v: false, label: "Não, é de outra pessoa" },
          ].map((o) => (
            <button
              key={String(o.v)}
              type="button"
              onClick={() => {
                setIsHolder(o.v);
                setReady(false);
                setMsg(null);
              }}
              className={`rounded-xl border-[1.5px] px-3.5 py-2 text-[13px] font-medium transition ${
                isHolder === o.v ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          {isHolder
            ? `Usamos o CPF do seu cadastro. No nome, digite exatamente como está impresso no cartão${holder.name ? ` (ex.: ${holder.name.toUpperCase()})` : ""}.`
            : "Preencha com o nome e o CPF do titular do cartão. O pedido continua no seu nome."}
        </p>
      </fieldset>

      {!ready && <p className="mt-3 text-sm text-muted">Carregando formulário seguro do Mercado Pago…</p>}
      <div className="mt-3">
        <CardPayment
          key={isHolder ? "titular" : "outro"} /* recria o formulário ao trocar a resposta */
          initialization={{
            amount: totalCents / 100,
            payer: isHolder
              ? { ...(email ? { email } : {}), ...(cpf ? { identification: { type: "CPF", number: cpf } } : {}) }
              : email
                ? { email }
                : undefined,
          }}
          customization={{
            paymentMethods: { maxInstallments, minInstallments: 1, types: { excluded: ["debit_card"] } },
            visual: { style: { theme: "default", customVariables: { baseColor: "#F7931E" } } },
          }}
          onReady={() => setReady(true)}
          onError={(e) => {
            // O Brick separa erros em "critical" (formulário inutilizável) e "non_critical" (avisos internos).
            const err = e as { type?: string; cause?: string; message?: string } | undefined;
            if (err?.type === "critical") {
              setMsg({ tone: "bad", text: "Não foi possível carregar o formulário do cartão. Atualize a página e tente de novo." });
            } else {
              console.warn("Mercado Pago Brick:", err?.cause ?? err?.message ?? "aviso não crítico");
            }
          }}
          onSubmit={async (formData) => {
            setMsg(null);
            const r = await createPayment({
              order_id: orderId,
              method: "card",
              card: {
                token: formData.token,
                payment_method_id: formData.payment_method_id,
                installments: formData.installments,
                payer: formData.payer,
              },
            });
            if (!r.ok) {
              setMsg({ tone: "bad", text: ERRORS[r.error] ?? "Não foi possível processar o pagamento. Tente de novo." });
              throw new Error(r.error); // o Brick volta a liberar o botão
            }
            if (r.status === "approved") {
              setProcessing(true); // a página recarrega como "Pago"
              return;
            }
            if (r.status === "pending") {
              setProcessing(true);
              setMsg({ tone: "wait", text: "Pagamento em análise pelo Mercado Pago. Esta página atualiza sozinha." });
              return;
            }
            setMsg({ tone: "bad", text: "Pagamento recusado pelo emissor do cartão. Confira os dados ou tente outro cartão." });
            throw new Error("rejected");
          }}
        />
      </div>
      {msg && (
        <p className={`mt-3 rounded-xl px-3 py-2.5 text-[13px] ${msg.tone === "bad" ? "bg-red/10 text-[#7a1f23]" : "bg-amber/10 text-[#6b4300]"}`}>{msg.text}</p>
      )}
      <p className="mt-3 text-xs text-muted">🔒 Os dados do cartão vão direto para o Mercado Pago. A Intell Motors não vê nem guarda o número do cartão.</p>
    </div>
  );
}
