"use client";
import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { addToCart, subscribeStockAlert } from "@/app/(loja)/actions";
import { brl } from "@/lib/format";
import { waLink } from "@/lib/store";
import { interestFreeOffer, maxInstallmentsFor, pixPrice, type PaymentRules } from "@/lib/payment";
import { useSelectedVariant } from "./variant-context";
import { colorOf, isLight } from "@/lib/colors";
import { useSiteContact } from "./site-contact";
import { askStore } from "@/lib/store-gate";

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
  const contact = useSiteContact(); // WhatsApp da loja que o site está mostrando (multiloja)
  // escolha compartilhada com a galeria (fotos por SKU); sem provider, funciona sozinho
  const ctx = useSelectedVariant();
  const [localSel, setLocalSel] = useState(defaultId);
  const selId = ctx?.selected ?? localSel;
  const setSelId = ctx?.setSelected ?? setLocalSel;
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const v = variants.find((x) => x.id === selId) ?? variants[0];
  const showPicker = !(variants.length === 1 && variants[0].name === "Padrão");
  // todas as variações têm nome de cor → amostras circulares; senão, botões de texto (ex.: 48V / 60V)
  const swatches = variants.every((x) => colorOf(x.name));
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
    // sacola só com a loja confirmada (ROADMAP A3): o estoque é o da loja escolhida
    if (contact?.multi && !contact.confirmed) return askStore();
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
        <div className="mt-6">
          <div className="mb-3 text-[15px] font-semibold">
            {swatches ? "Cor" : "Opção"}: <span className="font-normal text-ink-2">{v.name}</span>
            {v.available <= 0 && <span className="font-normal text-muted"> (esgotado)</span>}
          </div>
          {swatches ? (
            <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Cor">
              {variants.map((x) => {
                const hex = colorOf(x.name)!;
                const on = x.id === v.id;
                return (
                  <button
                    key={x.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${x.name}${x.available <= 0 ? ", esgotado" : ""}`}
                    title={x.name}
                    onClick={() => pick(x.id)}
                    className={`relative flex h-11 w-11 items-center justify-center rounded-full transition ${
                      on ? "ring-2 ring-brand ring-offset-2" : "hover:ring-2 hover:ring-line hover:ring-offset-2"
                    }`}
                  >
                    <span
                      className={`h-9 w-9 rounded-full ${isLight(hex) ? "ring-1 ring-black/15" : ""}`}
                      style={{ background: hex }}
                    />
                    {x.available <= 0 && (
                      <span className="absolute h-[2px] w-10 rotate-45 rounded bg-white/90 shadow-[0_0_0_1px_rgba(0,0,0,.15)]" aria-hidden />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {variants.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => pick(x.id)}
                  className={`rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-medium transition ${
                    x.id === v.id ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white hover:border-[#c7c7cc]"
                  } ${x.available <= 0 ? "text-muted line-through" : ""}`}
                >
                  {x.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* disponibilidade */}
      <div className="mt-4">
        {out ? (
          <StockAlert key={v.id} variantId={v.id} variantName={showPicker ? v.name : null} defaultEmail={userEmail} />
        ) : (
          <span className="inline-flex rounded-full bg-green/10 px-3 py-1 text-xs font-semibold text-green">
            ✔ {v.available === 1 ? "Última unidade" : v.available === 2 ? "Últimas 2 unidades" : "Em estoque"} · pronta entrega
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
            className="w-full rounded-full bg-brand py-3.5 text-[15px] font-medium text-white transition hover:bg-brand-600 disabled:opacity-60"
          >
            {pending ? "Aguarde…" : "Comprar agora"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => add(false)}
            className="w-full rounded-full border border-brand py-3.5 text-[15px] font-medium text-brand-700 transition hover:bg-brand-50 disabled:opacity-60"
          >
            Adicionar à sacola
          </button>
          <a
            href={waLink(waText, contact?.whatsapp)}
            target="_blank"
            rel="noopener"
            className="flex w-full items-center justify-center gap-2 py-2 text-[14px] font-medium text-[#128C7E] hover:underline"
          >
            Prefere comprar falando com a gente? Peça pelo WhatsApp
          </a>
          {msg && (
            <p className={`text-[13px] font-medium ${msg.ok ? "text-green" : "text-red"}`}>
              {msg.text} {msg.ok && <Link href="/carrinho" className="underline">Ver sacola</Link>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/*
 * Avise-me. O aviso chega pelo sininho do site para quem tem conta (cadastro logado ou com o mesmo
 * e-mail de uma conta). Envio por e-mail ainda não existe: os textos não prometem e-mail.
 */
function StockAlert({ variantId, variantName, defaultEmail }: { variantId: string; variantName: string | null; defaultEmail: string | null }) {
  const loggedIn = !!defaultEmail;
  const pathname = usePathname();
  const site = useSiteContact();
  // multiloja: o aviso é da loja que o site está mostrando (o nome só aparece com mais de uma loja no site)
  const storeName = site?.multi ? site.name : null;
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (state?.ok) {
    return (
      <div className="rounded-2xl bg-green/10 px-4 py-3 text-sm text-[#0f5132]">
        {loggedIn ? (
          <>✔ Pronto! Assim que chegar{storeName ? ` na ${storeName}` : ""}, avisamos no sininho 🔔 aqui do site.</>
        ) : (
          <>
            ✔ Anotado! Se você tiver (ou criar) conta na loja com <b>{email}</b>, o aviso aparece no sininho 🔔 do site assim que chegar.
          </>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-red/10 px-4 py-3.5 text-sm text-[#7a1f23]">
      🔔 <b>Esgotado{variantName ? ` na opção ${variantName}` : ""}{storeName ? ` (${storeName})` : ""}.</b>{" "}
      {loggedIn ? "Toque em Avise-me e avisamos aqui no site quando chegar." : "Deixe seu e-mail para ser avisado quando chegar."}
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
      {!loggedIn && (
        <p className="mt-2 text-xs">
          Com conta na loja, o aviso chega na hora pelo sininho.{" "}
          <Link href={`/entrar?next=${encodeURIComponent(pathname)}`} className="font-semibold underline">
            Entrar
          </Link>
        </p>
      )}
    </div>
  );
}
