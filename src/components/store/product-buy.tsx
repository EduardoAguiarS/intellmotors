"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { addToCart, subscribeStockAlert } from "@/app/(loja)/actions";
import { brl } from "@/lib/format";
import { waLink } from "@/lib/store";
import { interestFreeOffer, maxInstallmentsFor, pixPrice, type PaymentRules } from "@/lib/payment";

export type BuyVariant = { id: string; name: string; price: number; oldPrice: number | null; off: number; available: number };

export function ProductBuy({
  variants, defaultId, rules, productName, productUrl, userEmail,
}: {
  variants: BuyVariant[];
  defaultId: string;
  rules: PaymentRules;
  productName: string;
  productUrl: string;
  userEmail: string | null;
}) {
  const router = useRouter();
  const [selId, setSelId] = useState(defaultId);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const v = variants.find((x) => x.id === selId) ?? variants[0];
  const showPicker = !(variants.length === 1 && variants[0].name === "Padrão");
  const out = v.available <= 0;
  const maxQty = Math.max(1, Math.min(v.available, 99));
  const offer = interestFreeOffer(v.price, rules);
  const maxInst = maxInstallmentsFor(v.price, rules);

  function pick(id: string) {
    setSelId(id);
    setQty(1);
    setMsg(null);
  }

  function add(goToCart: boolean) {
    setMsg(null);
    start(async () => {
      const r = await addToCart(v.id, qty);
      if (!r.ok) return setMsg({ ok: false, text: r.error });
      if (goToCart) return router.push("/carrinho");
      setMsg({ ok: true, text: r.capped ? `Adicionado. Temos só ${r.capped} em estoque, ajustamos a quantidade.` : "Adicionado ao carrinho." });
      router.refresh();
    });
  }

  const waText = `Olá! Tenho interesse no ${productName}${showPicker ? ` (${v.name})` : ""}, ${qty} unidade${qty > 1 ? "s" : ""}. ${productUrl}`;

  return (
    <div>
      {/* preço */}
      <div className="text-[13px] text-muted line-through">{v.oldPrice ? brl(v.oldPrice) : "\u00a0"}</div>
      <div className="flex items-center gap-2.5">
        <span className="font-display text-[32px] font-extrabold tracking-tight">{brl(v.price)}</span>
        {v.off > 0 && <span className="rounded-full bg-green/10 px-2.5 py-0.5 text-xs font-semibold text-green">{v.off}% OFF</span>}
      </div>
      {offer && (
        <div className="text-[13px] font-semibold text-green">
          {offer.n}x de {brl(offer.each)} sem juros
          {maxInst > offer.n && <span className="font-normal text-muted"> · ou até {maxInst}x no cartão</span>}
        </div>
      )}
      {!offer && maxInst >= 2 && <div className="text-[13px] text-muted">em até {maxInst}x no cartão</div>}
      {rules.pixPct > 0 && (
        <div className="text-[13px] text-muted">
          ou <b className="text-ink">{brl(pixPrice(v.price, rules.pixPct))}</b> no Pix ({rules.pixPct.toLocaleString("pt-BR")}% off)
        </div>
      )}

      {/* variações */}
      {showPicker && (
        <div className="mt-5">
          <div className="mb-2 text-[13px] font-semibold text-ink-2">
            Opção: <b className="text-ink">{v.name}</b>
          </div>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => pick(x.id)}
                className={`rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-medium transition ${
                  x.id === v.id ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white hover:border-[#d3d7df]"
                } ${x.available <= 0 ? "text-muted line-through" : ""}`}
              >
                {x.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* disponibilidade */}
      <div className="mt-4">
        {out ? (
          <StockAlert key={v.id} variantId={v.id} variantName={showPicker ? v.name : null} defaultEmail={userEmail} />
        ) : (
          <span className="inline-flex rounded-full bg-green/10 px-3 py-1 text-xs font-semibold text-green">
            ✔ {v.available <= 2 ? `Últimas ${v.available} unidade${v.available > 1 ? "s" : ""}` : "Em estoque"} · pronta entrega
          </span>
        )}
      </div>

      {/* compra */}
      {!out && (
        <div className="mt-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm">Quantidade</span>
            <div className="inline-flex overflow-hidden rounded-xl border-[1.5px] border-line">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} className="h-[42px] w-10 text-lg disabled:text-line">−</button>
              <span className="flex w-10 items-center justify-center font-semibold">{qty}</span>
              <button type="button" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} className="h-[42px] w-10 text-lg disabled:text-line">+</button>
            </div>
          </div>
          <button
            type="button"
            disabled={pending}
            onClick={() => add(true)}
            className="w-full rounded-full border border-brand bg-brand py-3.5 text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(247,147,30,.7)] transition hover:bg-brand-600 disabled:opacity-60"
          >
            {pending ? "Aguarde…" : "Comprar agora"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => add(false)}
            className="w-full rounded-full border border-line bg-white py-3.5 text-[15px] font-semibold transition hover:shadow-md disabled:opacity-60"
          >
            Adicionar ao carrinho
          </button>
          <a
            href={waLink(waText)}
            target="_blank"
            rel="noopener"
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] py-3.5 text-[15px] font-semibold text-white"
          >
            💬 Pedir pelo WhatsApp
          </a>
          {msg && (
            <p className={`text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>
              {msg.text} {msg.ok && <Link href="/carrinho" className="underline">Ver carrinho</Link>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function StockAlert({ variantId, variantName, defaultEmail }: { variantId: string; variantName: string | null; defaultEmail: string | null }) {
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (state?.ok) {
    return (
      <div className="rounded-2xl bg-green/10 px-4 py-3 text-sm text-[#0f5132]">
        ✔ Pronto! Avisamos em <b>{email}</b> assim que chegar.
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-red/10 px-4 py-3.5 text-sm text-[#7a1f23]">
      🔔 <b>Esgotado{variantName ? ` na opção ${variantName}` : ""}.</b> Deixe seu e-mail e avisamos quando chegar.
      <form
        className="mt-2.5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await subscribeStockAlert(variantId, email);
            setState(r.ok ? { ok: true, text: "" } : { ok: false, text: r.error });
          });
        }}
      >
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="seu@email.com"
          className="w-full min-w-0 rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand"
        />
        <button disabled={pending} className="shrink-0 rounded-full bg-brand px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-60">
          {pending ? "…" : "Avise-me"}
        </button>
      </form>
      {state && !state.ok && <p className="mt-1.5 text-xs font-medium text-red">{state.text}</p>}
    </div>
  );
}
