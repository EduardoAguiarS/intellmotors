"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createManualOrder } from "@/app/admin/pedidos/novo/actions";
import { PAY_WITH } from "@/lib/sale-payment";
import { brl, centsToInput, parseBRL } from "@/lib/format";
import { formatCep } from "@/lib/cep";
import { maskCpf, maskPhone } from "@/lib/validators";
import { btn, inputCls } from "./ui";

/** elsewhere: saldo nas outras lojas, ex.: "Bataguassu: 2 · Epitácio: 1" (09/12/2026). */
export type VariantOption = { id: string; label: string; priceCents: number; available: number; elsewhere?: string };
type Line = { key: number; variantId: string; quantity: string; price: string };

const lbl = "mb-1.5 mt-3.5 block text-[13px] font-semibold text-ink-2";

export function ManualOrderForm({
  variants, sellers, me, storeId,
}: { variants: VariantOption[]; sellers: { user_id: string; name: string }[]; me: string; storeId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([{ key: 1, variantId: "", quantity: "1", price: "" }]);
  const [customer, setCustomer] = useState({ name: "", whatsapp: "", cpf: "", email: "" });
  const [delivery, setDelivery] = useState<"pickup" | "delivery">("pickup");
  const [address, setAddress] = useState({ cep: "", street: "", number: "", complement: "", district: "", city: "", state: "SP" });
  const [fee, setFee] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [note, setNote] = useState("");
  // vendedor da venda (0066): já vem quem está lançando
  const [seller, setSeller] = useState(sellers.some((s) => s.user_id === me) ? me : sellers[0]?.user_id ?? "");
  // forma de pagamento (0070): sai no recibo
  const [paidWith, setPaidWith] = useState("");
  const [installments, setInstallments] = useState("");

  const byId = new Map(variants.map((v) => [v.id, v]));
  const priceOf = (l: Line) => parseBRL(l.price) ?? 0;
  const qtyOf = (l: Line) => Number(l.quantity) || 0;
  const subtotal = lines.reduce((s, l) => s + (Number.isNaN(priceOf(l)) ? 0 : priceOf(l)) * qtyOf(l), 0);
  const feeCents = delivery === "delivery" ? parseBRL(fee) ?? 0 : 0;

  const setLine = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function submit() {
    setError(null);
    start(async () => {
      const r = await createManualOrder({
        customer,
        items: lines.map((l) => ({ variantId: l.variantId, quantity: qtyOf(l), unitPriceCents: priceOf(l) })),
        delivery,
        address,
        feeCents: Number.isNaN(feeCents) ? -1 : feeCents,
        paymentNote,
        note,
        sellerId: seller,
        storeId,
        paidWith,
        installments: Number(installments) || 1,
      });
      if (r.ok) router.push(`/admin/pedidos/${r.id}?ok=${encodeURIComponent("Venda registrada como paga. O estoque foi baixado.")}`);
      else setError(r.error);
    });
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
          <h2 className="font-display text-[15px] font-semibold">Produtos</h2>
          <p className="mt-0.5 text-[13px] text-muted">O preço vem do cadastro, mas pode ser ajustado (desconto negociado).</p>
          {lines.map((l) => {
            const v = byId.get(l.variantId);
            const over = v && qtyOf(l) > v.available;
            return (
              // celular: produto na linha toda; quantidade, preço e remover na linha de baixo
              <div key={l.key} className="mt-3 grid grid-cols-[1fr_1.4fr_auto] items-end gap-2 border-b border-line-2 pb-3 last-of-type:border-0 sm:grid-cols-[1fr_80px_130px_auto] sm:border-0 sm:pb-0">
                <label className="col-span-3 block sm:col-span-1">
                  <span className={lbl}>Produto</span>
                  <select
                    value={l.variantId}
                    onChange={(e) => {
                      const nv = byId.get(e.target.value);
                      setLine(l.key, { variantId: e.target.value, price: nv && nv.priceCents > 0 ? centsToInput(nv.priceCents) : "" });
                    }}
                    className={inputCls}
                  >
                    <option value="">Escolha…</option>
                    {variants.map((o) => (
                      <option key={o.id} value={o.id} disabled={o.available <= 0}>
                        {o.label} — disp. {o.available}{o.elsewhere ? ` · outras lojas: ${o.elsewhere}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className={lbl}>Qtd.</span>
                  <input value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value.replace(/\D/g, "") })} inputMode="numeric" className={`${inputCls} ${over ? "border-red" : ""}`} />
                </label>
                <label className="block">
                  <span className={lbl}>Preço un. (R$)</span>
                  <input value={l.price} onChange={(e) => setLine(l.key, { price: e.target.value })} inputMode="decimal" className={inputCls} />
                </label>
                <button
                  type="button"
                  onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}
                  className={btn("ghost", "sm")}
                  aria-label="Remover item"
                >
                  ✕
                </button>
                {over && (
              <p className="col-span-3 text-xs text-red sm:col-span-4">
                Só há {v.available} disponível.
                {v.elsewhere && <> Tem em {v.elsewhere}: transfira em Estoque → Transferir, ou lance a venda por essa loja.</>}
              </p>
            )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setLines((ls) => [...ls, { key: Date.now(), variantId: "", quantity: "1", price: "" }])}
            className={`${btn("soft", "sm")} mt-4`}
          >
            + Item
          </button>
        </section>

        <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
          <h2 className="font-display text-[15px] font-semibold">Cliente</h2>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <label className="block"><span className={lbl}>Nome *</span>
              <input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} className={inputCls} />
            </label>
            <label className="block"><span className={lbl}>WhatsApp</span>
              <input value={customer.whatsapp} onChange={(e) => setCustomer({ ...customer, whatsapp: maskPhone(e.target.value) })} inputMode="tel" placeholder="(18) 99999-0000" className={inputCls} />
            </label>
            <label className="block"><span className={lbl}>CPF (para garantia)</span>
              <input value={customer.cpf} onChange={(e) => setCustomer({ ...customer, cpf: maskCpf(e.target.value) })} inputMode="numeric" className={inputCls} />
            </label>
            <label className="block"><span className={lbl}>E-mail</span>
              <input value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} type="email" className={inputCls} />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-4 sm:p-6">
          <h2 className="font-display text-[15px] font-semibold">Entrega</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
            {(["pickup", "delivery"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDelivery(d)}
                className={`min-h-12 rounded-xl border-[1.5px] px-3 py-2.5 text-sm font-medium sm:px-4 ${delivery === d ? "border-brand bg-brand-50 text-brand-700" : "border-line bg-white"}`}
              >
                {d === "pickup" ? "Retirada na loja / já levou" : "Entregar"}
              </button>
            ))}
          </div>
          {delivery === "delivery" && (
            <div className="grid gap-x-4 sm:grid-cols-[140px_1fr_100px]">
              <label className="block"><span className={lbl}>CEP</span>
                <input value={address.cep} onChange={(e) => setAddress({ ...address, cep: formatCep(e.target.value) })} inputMode="numeric" className={inputCls} />
              </label>
              <label className="block"><span className={lbl}>Rua *</span>
                <input value={address.street} onChange={(e) => setAddress({ ...address, street: e.target.value })} className={inputCls} />
              </label>
              <label className="block"><span className={lbl}>Nº *</span>
                <input value={address.number} onChange={(e) => setAddress({ ...address, number: e.target.value })} className={inputCls} />
              </label>
              <label className="block"><span className={lbl}>Bairro</span>
                <input value={address.district} onChange={(e) => setAddress({ ...address, district: e.target.value })} className={inputCls} />
              </label>
              <label className="block"><span className={lbl}>Cidade *</span>
                <input value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} className={inputCls} />
              </label>
              <label className="block"><span className={lbl}>Frete (R$)</span>
                <input value={fee} onChange={(e) => setFee(e.target.value)} inputMode="decimal" placeholder="0,00" className={inputCls} />
              </label>
            </div>
          )}
        </section>
      </div>

      <aside className="rounded-2xl border border-line bg-white p-4 sm:p-6 xl:sticky xl:top-6">
        <h2 className="font-display text-[15px] font-semibold">Pagamento</h2>
        <label className="block"><span className={lbl}>Vendedor *</span>
          <select value={seller} onChange={(e) => setSeller(e.target.value)} className={inputCls}>
            {sellers.map((s) => (
              <option key={s.user_id} value={s.user_id}>{s.name}{s.user_id === me ? " (você)" : ""}</option>
            ))}
          </select>
        </label>
        <label className="block"><span className={lbl}>Forma de pagamento *</span>
          <select value={paidWith} onChange={(e) => setPaidWith(e.target.value)} className={inputCls}>
            <option value="">Escolha…</option>
            {PAY_WITH.filter((p) => !p.hidden).map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </label>
        <label className="block"><span className={lbl}>Parcelas</span>
          <select value={installments || "1"} onChange={(e) => setInstallments(e.target.value)} className={inputCls}>
            <option value="1">À vista</option>
            {Array.from({ length: 47 }, (_, i) => i + 2).map((n) => (
              <option key={n} value={n}>{n}x</option>
            ))}
          </select>
        </label>
        <label className="block"><span className={lbl}>Detalhe do pagamento</span>
          <input value={paymentNote} onChange={(e) => setPaymentNote(e.target.value)} placeholder="Opcional. Ex.: maquininha da loja, entrada + parcelas" className={inputCls} />
        </label>
        <label className="block"><span className={lbl}>Observação</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: vendido pela Maria no WhatsApp" className={inputCls} />
        </label>
        <table className="mt-5 w-full text-sm">
          <tbody>
            <tr><td className="py-1 text-muted">Produtos</td><td className="py-1 text-right">{brl(subtotal)}</td></tr>
            {delivery === "delivery" && (
              <tr><td className="py-1 text-muted">Frete</td><td className="py-1 text-right">{Number.isNaN(feeCents) ? "—" : brl(feeCents)}</td></tr>
            )}
            <tr className="border-t border-line-2">
              <td className="pt-2 font-bold">Total</td>
              <td className="font-display pt-2 text-right text-xl font-extrabold">{brl(subtotal + (Number.isNaN(feeCents) ? 0 : feeCents))}</td>
            </tr>
          </tbody>
        </table>
        {error && <p className="mt-3 text-[13px] font-medium text-red">⚠️ {error}</p>}
        <button type="button" onClick={submit} disabled={pending} className={`${btn("primary")} mt-5 w-full`}>
          {pending ? "Registrando…" : "Registrar venda paga"}
        </button>
        <p className="mt-3 text-xs text-muted">O pedido entra como <b>Pago</b> e o estoque baixa na hora. Depois é só seguir separação e entrega normalmente.</p>
      </aside>
    </div>
  );
}
