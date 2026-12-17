"use client";
import { useEffect, useRef, useState, useTransition, type InputHTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  lookupCepAction, placeOrder, quoteCheckout, requestRelease, type Quote,
} from "@/app/(loja)/checkout/actions";
import { chooseSiteStore } from "@/app/(loja)/actions";
import { formatCep } from "@/lib/cep";
import { brl, fmtDateTime } from "@/lib/format";
import { checkoutError, type DeliveryMethod, type ErrorField, type PaymentMethod } from "@/lib/orders";
import { interestFreeOffer, maxInstallmentsFor, type PaymentRules } from "@/lib/payment";
import { digits, isValidCpf, isValidPhone, maskCpf, maskDate, maskPhone, parseBirth } from "@/lib/validators";

export type CheckoutProfile = {
  full_name: string; whatsapp: string; phone_is_whatsapp: boolean; cpf: string; birth: string;
  cep: string; street: string; number: string; complement: string; district: string; city: string; state: string;
};
export type ReleaseInfo = { token: string; cep: string; city: string | null; feeCents: number; expiresAt: string; valid: boolean };
type Line = { id: string; name: string; variant: string; quantity: number; total: number; image: string | null };

const inputCls =
  "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:bg-line-2 disabled:text-muted";

const profileOk = (f: CheckoutProfile) =>
  f.full_name.trim().split(/\s+/).length >= 2 && isValidPhone(f.whatsapp) && isValidCpf(f.cpf) && !!parseBirth(f.birth);

export function CheckoutForm({
  profile, email, lines, release, initialQuote, sellerDirectHours, online, storeAddress, storeName = null,
}: {
  profile: CheckoutProfile;
  email: string | null;
  lines: Line[];
  release: ReleaseInfo | null;
  initialQuote: Quote | null;
  sellerDirectHours: number;
  /** Pix e cartão online ligados em Configurações → Pagamentos (0080) */
  online: { pix: boolean; card: boolean };
  /** endereço da loja do carrinho (retirada) */
  storeAddress: string;
  /** multiloja: nome da loja do carrinho (só quando há mais de uma loja no site) */
  storeName?: string | null;
}) {
  const router = useRouter();
  const [f, setF] = useState<CheckoutProfile>({
    ...profile,
    whatsapp: maskPhone(profile.whatsapp),
    cpf: maskCpf(profile.cpf),
  });
  const [editProfile, setEditProfile] = useState(!profileOk(profile));
  const [delivery, setDelivery] = useState<DeliveryMethod>("delivery");
  const [payment, setPayment] = useState<PaymentMethod>(
    online.pix ? "mercadopago_pix" : online.card ? "mercadopago_card" : "seller_direct",
  );
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponMsg, setCouponMsg] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(initialQuote);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState<{ field: ErrorField; text: string } | null>(null);
  const [releaseMsg, setReleaseMsg] = useState<string | null>(null);
  const [placing, startPlacing] = useTransition();
  const reqId = useRef(0);
  const lastCep = useRef(digits(profile.cep));

  const token = release?.valid ? release.token : null;
  const set = (k: keyof CheckoutProfile, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));
  const cepDigits = digits(f.cep);

  // CEP só entra no cálculo quando está completo; incompleto, o banco calcula o resto
  // (produtos, cupom, Pix) e marca a entrega como pendente. Assim o cupom funciona antes do endereço.
  const quoteCep = delivery === "delivery" && cepDigits.length === 8 ? cepDigits : null;

  // recalcula valores no servidor a cada mudança relevante
  useEffect(() => {
    const id = ++reqId.current;
    setQuoting(true);
    const t = setTimeout(async () => {
      const q = await quoteCheckout({ delivery, payment, cep: quoteCep, coupon, token });
      if (id !== reqId.current) return; // resposta antiga
      setQuoting(false);
      if (!q) return;
      const cErr = q.errors.find((e) => e.startsWith("coupon_"));
      if (cErr && coupon) {
        setCouponMsg(checkoutError(cErr).text);
        setCoupon(null);
        return;
      }
      setQuote(q);
    }, 250);
    return () => clearTimeout(t);
  }, [delivery, payment, quoteCep, coupon, token]);

  // CEP completo → preenche endereço pelo ViaCEP
  useEffect(() => {
    if (cepDigits.length !== 8 || cepDigits === lastCep.current) return;
    lastCep.current = cepDigits;
    lookupCepAction(cepDigits).then((info) => {
      // CEP novo: o endereço antigo não vale mais. Se o ViaCEP não conhece o CEP, limpa para o cliente digitar
      // (evita finalizar com rua de uma cidade e CEP de outra).
      setF((s) => {
        const sameStreet = !!info?.street && info.street === s.street; // só corrigiu um dígito do CEP
        return {
          ...s,
          street: info?.street ?? "",
          district: info?.district ?? "",
          city: info?.city ?? "",
          state: info?.state ?? "",
          number: sameStreet ? s.number : "",
          complement: sameStreet ? s.complement : "",
        };
      });
    });
  }, [cepDigits]);

  // loja sem retirada (cadastro da loja): só entrega
  const pickupOff = quote?.store_pickup === false;
  useEffect(() => {
    if (pickupOff && delivery === "pickup") setDelivery("delivery");
  }, [pickupOff, delivery]);

  const status = delivery === "pickup" ? "pickup" : quote?.cep_status ?? null;
  const canPay = status === "pickup" || status === "served" || status === "released";
  const stockError = quote?.errors.some((e) => e.startsWith("insufficient_stock"));

  const rules: PaymentRules | null =
    quote && quote.max_installments
      ? { pixPct: 0, maxInstallments: quote.max_installments, interestFree: quote.interest_free ?? 1, minInstallmentCents: quote.min_installment_cents }
      : null;
  const cardTotal = quote ? quote.total + (payment === "mercadopago_pix" ? quote.pix_discount : 0) : 0;
  const offer = rules ? interestFreeOffer(cardTotal, rules) : null;
  const maxInst = rules ? maxInstallmentsFor(cardTotal, rules) : 1;

  function finish() {
    setError(null);
    startPlacing(async () => {
      const r = await placeOrder({ ...f, delivery, payment, cep: f.cep, coupon, token });
      if (r.ok) return router.push(`/pedido/${r.orderId}`);
      setError({ field: r.field, text: r.error });
      if (r.field === "profile") setEditProfile(true);
    });
  }

  async function askRelease() {
    setReleaseMsg(null);
    const w = window.open("", "_blank"); // abre já no clique para não ser bloqueado
    const r = await requestRelease(f.cep);
    if (!r.ok) {
      w?.close();
      return setReleaseMsg(r.error);
    }
    if (w) w.location.href = r.waUrl;
    else window.location.href = r.waUrl;
    setReleaseMsg("Pronto! Seu carrinho ficou salvo. Quando a loja liberar, você recebe um link por e-mail para concluir.");
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
      <div className="space-y-5">
        {release && (
          <Notice tone={release.valid ? "ok" : "bad"}>
            {release.valid ? (
              <>
                🔓 <b>Venda liberada pela loja</b> para o CEP {release.cep}
                {release.city && ` (${release.city})`}. Frete combinado: <b>{release.feeCents ? brl(release.feeCents) : "grátis"}</b>. Link válido até{" "}
                <b>{fmtDateTime(release.expiresAt)}</b>.
              </>
            ) : (
              <>Este link de liberação expirou ou já foi usado. Fale com a loja pelo WhatsApp para gerar outro.</>
            )}
          </Notice>
        )}

        {/* 1. dados pessoais */}
        <Card title="Seus dados" step={1} action={!editProfile && <TextButton onClick={() => setEditProfile(true)}>Editar</TextButton>}>
          {editProfile ? (
            <>
              <Notice tone="info">ℹ️ CPF e data de nascimento são exigidos para o pagamento e para emitir a garantia.</Notice>
              <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
                <Input label="Nome completo" value={f.full_name} onChange={(v) => set("full_name", v)} autoComplete="name" />
                <div>
                  <Input label="Telefone" value={f.whatsapp} onChange={(v) => set("whatsapp", maskPhone(v))} inputMode="tel" placeholder="(18) 99999-0000" autoComplete="tel" />
                  <label className="mt-2 flex items-center gap-2 text-sm text-ink-2">
                    <input type="checkbox" checked={f.phone_is_whatsapp} onChange={(e) => set("phone_is_whatsapp", e.target.checked)} className="h-4 w-4 accent-brand" />
                    Este número é WhatsApp
                  </label>
                </div>
                <Input label="CPF" value={f.cpf} onChange={(v) => set("cpf", maskCpf(v))} inputMode="numeric" placeholder="000.000.000-00" invalid={digits(f.cpf).length === 11 && !isValidCpf(f.cpf)} />
                <Input label="Data de nascimento" value={f.birth} onChange={(v) => set("birth", maskDate(v))} inputMode="numeric" placeholder="dd/mm/aaaa" autoComplete="bday" />
              </div>
            </>
          ) : (
            <p className="text-sm text-ink-2">
              <b className="text-ink">{f.full_name}</b> · {f.whatsapp}{f.phone_is_whatsapp ? " (WhatsApp)" : ""} · CPF {f.cpf}
              {email && <span className="block text-muted">{email}</span>}
            </p>
          )}
          {error?.field === "profile" && <ErrorText>{error.text}</ErrorText>}
        </Card>

        {/* 2. entrega */}
        <Card title="Entrega" step={2}>
          {storeName && (
            <p className="-mt-1 mb-3 text-[13px] text-muted">
              🏬 Comprando em <b className="text-ink">{storeName}</b> (estoque, entrega e retirada desta loja)
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <RadioCard on={delivery === "delivery"} onClick={() => setDelivery("delivery")} title="Receber em casa" sub="Entrega pela nossa equipe" />
            <RadioCard
              on={delivery === "pickup"}
              onClick={() => setDelivery("pickup")}
              disabled={!!token || pickupOff}
              title="Retirar na loja"
              sub={pickupOff ? "Esta loja não tem retirada" : `${storeAddress.split(" — ")[0]} · grátis`}
            />
          </div>

          {delivery === "delivery" && (
            <>
              <div className="mt-2 grid gap-x-4 sm:grid-cols-[180px_1fr_120px]">
                <Input label="CEP" value={f.cep} onChange={(v) => set("cep", formatCep(v))} inputMode="numeric" placeholder="00000-000" disabled={!!token} autoComplete="postal-code" />
                <Input label="Rua" value={f.street} onChange={(v) => set("street", v)} autoComplete="address-line1" />
                <Input label="Número" value={f.number} onChange={(v) => set("number", v)} />
              </div>
              <div className="grid gap-x-4 sm:grid-cols-[1fr_1fr_1fr_80px]">
                <Input label="Complemento" value={f.complement} onChange={(v) => set("complement", v)} placeholder="opcional" />
                <Input label="Bairro" value={f.district} onChange={(v) => set("district", v)} />
                <Input label="Cidade" value={f.city} onChange={(v) => set("city", v)} />
                <Input label="UF" value={f.state} onChange={(v) => set("state", v.toUpperCase().slice(0, 2))} />
              </div>

              <div className="mt-4">
                {status === "served" && quote && (
                  <Notice tone="ok">
                    ✔ <b>Entregamos no seu CEP</b> — {quote.area_name}. <FeeExplanation q={quote} />
                  </Notice>
                )}
                {status === "not_served" && !token && quote?.other_store_id && (
                  // multiloja: esta loja não entrega no CEP, mas outra do site entrega
                  <Notice tone="info">
                    <span className="block">📍 A {quote.store_name ?? "loja escolhida"} não entrega no CEP {f.cep}.</span>
                    <span className="mt-0.5 block">
                      🚚 Mas a <b>{quote.other_store_name}</b> entrega aí
                      {quote.other_store_fee != null && (quote.other_store_fee ? `, com frete de ${brl(quote.other_store_fee)}` : ", com frete grátis")}.
                    </span>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <form action={chooseSiteStore}>
                        <input type="hidden" name="store" value={quote.other_store_id} />
                        <input type="hidden" name="next" value="/checkout" />
                        <button className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white">Comprar na {quote.other_store_name}</button>
                      </form>
                      {!pickupOff && (
                        <button type="button" onClick={() => setDelivery("pickup")} className="rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold text-ink">
                          Retirar na {quote.store_name ?? "loja"}
                        </button>
                      )}
                    </div>
                  </Notice>
                )}
                {status === "not_served" && !token && !quote?.other_store_id && (
                  <Notice tone="bad">
                    <div>
                      📍 <b>Ainda não entregamos no CEP {f.cep}{f.city && ` (${f.city}/${f.state})`}.</b>
                      <br />
                      Mas talvez a gente consiga atender você. Fale com a loja: seu carrinho fica salvo e, se der certo, você recebe um link por e-mail
                      para concluir.
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={askRelease} className="rounded-full bg-[#25D366] px-4 py-2 text-[13px] font-semibold text-white">
                          💬 Consultar entrega pelo WhatsApp
                        </button>
                        {!pickupOff && (
                          <button type="button" onClick={() => setDelivery("pickup")} className="rounded-full border border-line bg-white px-4 py-2 text-[13px] font-semibold text-ink">
                            Prefiro retirar na loja
                          </button>
                        )}
                      </div>
                      {releaseMsg && <p className="mt-2 text-[13px] font-medium">{releaseMsg}</p>}
                    </div>
                  </Notice>
                )}
              </div>
            </>
          )}
          {delivery === "pickup" && (
            <div className="mt-4">
              <Notice tone="ok">🏬 <b>Retirada na loja</b> — {storeAddress}. Avisamos no WhatsApp quando estiver pronto.</Notice>
            </div>
          )}
          {error?.field === "address" && <ErrorText>{error.text}</ErrorText>}
        </Card>

        {/* 3. pagamento */}
        {canPay && quote && (
          <Card title="Pagamento" step={3}>
            {!online.pix && !online.card && (
              <p className="mb-3 text-[13px] text-muted">
                Por enquanto, o pagamento é combinado direto com a loja. Reservamos os produtos e chamamos você no WhatsApp.
              </p>
            )}
            <div className="space-y-3">
              {online.pix && (
                <RadioCard
                  on={payment === "mercadopago_pix"}
                  onClick={() => setPayment("mercadopago_pix")}
                  title="Pix"
                  chip={quote.pix_potential > 0 ? { tone: "ok", text: `economize ${brl(quote.pix_potential)}` } : undefined}
                  sub="Aprovação imediata · QR Code na próxima tela"
                />
              )}
              {online.card && (
                <RadioCard
                  on={payment === "mercadopago_card"}
                  onClick={() => setPayment("mercadopago_card")}
                  title="Cartão de crédito"
                  chip={offer ? { tone: "info", text: `${offer.n}x de ${brl(offer.each)} sem juros` } : undefined}
                  sub={`Visa, Master, Elo, Amex · Mercado Pago${maxInst > (offer?.n ?? 1) ? ` · até ${maxInst}x` : ""}`}
                />
              )}
              <RadioCard
                on={payment === "seller_direct"}
                onClick={() => setPayment("seller_direct")}
                title="Combinar com o vendedor"
                sub={`Reservamos por ${sellerDirectHours} h. Você acerta direto com a loja (maquininha, transferência, financiamento).`}
              />
            </div>
            {quote.coupon_dropped && (
              <p className="mt-3 text-[13px] text-amber">
                No Pix o desconto é maior que o do cupom, então aplicamos só o Pix (eles não acumulam nesta loja).
              </p>
            )}
          </Card>
        )}
      </div>

      {/* resumo */}
      <aside className="rounded-2xl border border-line bg-white p-6 lg:sticky lg:top-[140px]">
        <h2 className="font-display text-lg font-bold">Resumo</h2>
        <div className="mt-3 space-y-2.5">
          {lines.map((l) => (
            <div key={l.id} className="flex items-center gap-3 text-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-bg text-lg">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {l.image ? <img src={l.image} alt="" className="h-full w-full object-cover" /> : "🛴"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 font-medium">{l.name}</span>
                <span className="text-xs text-muted">{l.quantity}x{l.variant !== "Padrão" && ` · ${l.variant}`}</span>
              </span>
              <span className="font-medium">{brl(l.total)}</span>
            </div>
          ))}
        </div>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setCouponMsg(null);
            if (couponInput.trim()) setCoupon(couponInput.trim().toUpperCase());
          }}
        >
          <input value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="Cupom" className={inputCls} />
          <button className="shrink-0 rounded-full border border-line px-4 text-[13px] font-semibold">Aplicar</button>
        </form>
        {quote?.coupon_code && (
          <p className="mt-1.5 text-[13px] font-medium text-green">
            ✔ {quote.coupon_code} aplicado{" "}
            <button type="button" onClick={() => { setCoupon(null); setCouponInput(""); }} className="text-muted underline">remover</button>
          </p>
        )}
        {couponMsg && <p className="mt-1.5 text-[13px] font-medium text-red">{couponMsg}</p>}

        {quote && (
          <table className={`mt-4 w-full text-sm transition ${quoting ? "opacity-50" : ""}`}>
            <tbody>
              <Row label="Produtos" value={brl(quote.subtotal)} />
              {quote.discount > 0 && <Row label={`Cupom ${quote.coupon_code ?? ""}`} value={`− ${brl(quote.discount)}`} green />}
              {quote.pix_discount > 0 && (
                <Row
                  label={`Desconto Pix (${pctLabel(quote.pix_discount, quote.subtotal - quote.discount)} sobre ${brl(quote.subtotal - quote.discount)})`}
                  value={`− ${brl(quote.pix_discount)}`}
                  green
                />
              )}
              <Row
                label="Entrega"
                value={delivery === "pickup" ? "Retirada · grátis" : canPay ? (quote.fee ? brl(quote.fee) : "Grátis") : "—"}
                green={canPay && quote.fee === 0}
              />
              {delivery === "delivery" && canPay && quote.free_missing != null && quote.free_missing > 0 && (
                <tr>
                  <td colSpan={2} className="pb-1 text-right text-xs text-muted">
                    faltam {brl(quote.free_missing)} para frete grátis
                  </td>
                </tr>
              )}
              <tr className="border-t border-line-2">
                <td className="pt-3 font-bold">Total</td>
                <td className="font-display pt-3 text-right text-[22px] font-extrabold">{brl(quote.total)}</td>
              </tr>
            </tbody>
          </table>
        )}

        {stockError && (
          <Notice tone="bad">
            Algum item esgotou ou mudou de quantidade. <Link href="/carrinho" className="font-semibold underline">Revisar carrinho</Link>
          </Notice>
        )}
        {error && error.field !== "profile" && error.field !== "address" && <ErrorText>{error.text}</ErrorText>}

        <button
          type="button"
          onClick={finish}
          disabled={!canPay || placing || quoting || !quote || stockError}
          className="mt-5 w-full rounded-full bg-brand py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_color-mix(in_srgb,var(--color-brand)_70%,transparent)] transition hover:bg-brand-600 disabled:opacity-50"
        >
          {placing ? "Criando pedido…" : payment === "seller_direct" ? "Reservar pedido" : "Finalizar compra"}
        </button>
        {!canPay && delivery === "delivery" && (
          <p className="mt-2 text-center text-xs text-muted">
            {status === "not_served" ? "“Finalizar compra” aparece assim que a loja liberar." : "Informe o CEP para calcular a entrega."}
          </p>
        )}
        {quote && canPay && (
          <p className="mt-3 text-center text-xs text-muted">
            🔒 Estoque reservado por {payment === "seller_direct" ? `${sellerDirectHours} h` : `${quote.reserve_minutes} min`} ao confirmar.
          </p>
        )}
      </aside>
    </div>
  );
}

/* ---------- peças ---------- */

/** 121,23 sobre 4.041,00 → "3%"; com produtos de % diferentes pode dar fração ("4,2%"). */
function pctLabel(part: number, base: number) {
  if (!base) return "";
  const p = Math.round((part / base) * 1000) / 10;
  return `${p.toLocaleString("pt-BR")}%`;
}

/** Explica de onde veio o valor da entrega. */
function FeeExplanation({ q }: { q: Quote }) {
  if (q.fee_reason === "free_product") return <>Entrega grátis: este pedido tem produto com frete grátis.</>;
  if (q.fee_reason === "free_threshold")
    return <>Entrega grátis: pedido acima de {brl(q.free_above ?? 0)}.</>;
  if (q.fee === 0) return <>Entrega grátis.</>;
  return (
    <>
      Entrega {brl(q.fee)}
      {q.shipping_extra > 0 && (
        <span className="text-[#0f5132]/80">
          {" "}({q.area_fee ? `${brl(q.area_fee)} da região + ` : ""}
          {brl(q.shipping_extra)} de acréscimo por produto volumoso)
        </span>
      )}
      .
      {q.free_missing != null && q.free_missing > 0 && (
        <b className="mt-1 block">🚚 Faltam {brl(q.free_missing)} em produtos para ganhar frete grátis.</b>
      )}
    </>
  );
}

function Card({ title, step, action, children }: { title: string; step: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display flex items-center gap-2.5 text-lg font-bold">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-xs text-white">{step}</span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Input({
  label, value, onChange, invalid, ...rest
}: { label: string; value: string; onChange: (v: string) => void; invalid?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <label className="block">
      <span className="mb-1.5 mt-3.5 block text-[13px] font-semibold text-ink-2">{label}</span>
      <input {...rest} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} ${invalid ? "border-red" : ""}`} />
      {invalid && <span className="mt-1 block text-xs text-red">Confira os números.</span>}
    </label>
  );
}

function RadioCard({
  on, onClick, title, sub, chip, disabled,
}: { on: boolean; onClick: () => void; title: string; sub: string; chip?: { tone: "ok" | "info"; text: string }; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full items-center gap-3 rounded-[14px] border-[1.5px] p-4 text-left transition disabled:opacity-50 ${
        on ? "border-brand bg-brand-50 shadow-[0_0_0_4px_rgba(247,147,30,.1)]" : "border-line bg-white hover:border-[#d3d7df]"
      }`}
    >
      <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-brand" : "border-[#c4c8d0]"}`}>
        {on && <span className="h-2 w-2 rounded-full bg-brand" />}
      </span>
      <span>
        <b className="text-sm">{title}</b>
        {chip && (
          <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-semibold ${chip.tone === "ok" ? "bg-green/10 text-green" : "bg-blue/10 text-blue"}`}>
            {chip.text}
          </span>
        )}
        <span className="block text-[13px] text-muted">{sub}</span>
      </span>
    </button>
  );
}

function Notice({ tone, children }: { tone: "ok" | "bad" | "info"; children: ReactNode }) {
  const cls = tone === "ok" ? "bg-green/10 text-[#0f5132]" : tone === "bad" ? "bg-red/10 text-[#7a1f23]" : "bg-blue/10 text-[#1a3d99]";
  return <div className={`mt-3 rounded-2xl px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

function Row({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <tr>
      <td className="py-1.5 text-muted">{label}</td>
      <td className={`py-1.5 text-right ${green ? "text-green" : ""}`}>{value}</td>
    </tr>
  );
}

function TextButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="text-[13px] font-semibold text-brand-700">
      {children}
    </button>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[13px] font-medium text-red">⚠️ {children}</p>;
}
