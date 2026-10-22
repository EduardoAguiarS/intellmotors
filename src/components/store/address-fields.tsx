"use client";
import { useRef, useState } from "react";
import { lookupCepAction } from "@/app/(loja)/checkout/actions";
import { formatCep } from "@/lib/cep";
import { digits } from "@/lib/validators";

export type Address = { cep: string; street: string; number: string; complement: string; district: string; city: string; state: string };

const input = "w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15";
const lbl = "mb-1.5 mt-3.5 block text-[13px] font-semibold text-ink-2";

/**
 * Endereço começando pelo CEP: ao completar os 8 números, busca no ViaCEP e preenche rua, bairro,
 * cidade e UF, e leva o cursor para o número. Campos com `name` para formulários comuns.
 */
export function AddressFields({ initial }: { initial: Address }) {
  const [a, setA] = useState<Address>({ ...initial, cep: initial.cep ? formatCep(initial.cep) : "" });
  const [status, setStatus] = useState<null | "loading" | "found" | "notfound">(null);
  const numberRef = useRef<HTMLInputElement>(null);
  const last = useRef(digits(initial.cep));
  const set = (k: keyof Address, v: string) => setA((s) => ({ ...s, [k]: v }));

  async function onCep(v: string) {
    const masked = formatCep(v);
    set("cep", masked);
    const d = digits(masked);
    if (d.length !== 8 || d === last.current) return;
    last.current = d;
    setStatus("loading");
    const info = await lookupCepAction(d);
    if (!info) {
      setStatus("notfound");
      setA((s) => ({ ...s, street: "", district: "", city: "", state: "", number: "", complement: "" }));
      return;
    }
    setStatus("found");
    setA((s) => ({ ...s, street: info.street, district: info.district, city: info.city, state: info.state, number: "", complement: "" }));
    // CEP de rua: pula direto para o número
    setTimeout(() => (info.street ? numberRef.current : null)?.focus(), 0);
  }

  return (
    <div>
      <div className="grid items-end gap-x-4 sm:grid-cols-[180px_1fr]">
        <label className="block">
          <span className={lbl}>CEP</span>
          <input name="cep" value={a.cep} onChange={(e) => onCep(e.target.value)} inputMode="numeric" placeholder="00000-000" autoComplete="postal-code" className={input} />
        </label>
        <p className="pb-2.5 text-xs text-muted">
          {status === "loading" && "Buscando endereço…"}
          {status === "found" && "✔ Endereço encontrado. Confira e complete o número."}
          {status === "notfound" && <span className="text-amber">CEP não encontrado. Preencha o endereço abaixo.</span>}
          {!status && (
            <a href="https://buscacepinter.correios.com.br/" target="_blank" rel="noopener" className="underline">
              Não sei meu CEP
            </a>
          )}
        </p>
      </div>
      <div className="grid gap-x-4 sm:grid-cols-[1fr_110px]">
        <label className="block"><span className={lbl}>Rua</span><input name="street" value={a.street} onChange={(e) => set("street", e.target.value)} autoComplete="address-line1" className={input} /></label>
        <label className="block"><span className={lbl}>Número</span><input ref={numberRef} name="number" value={a.number} onChange={(e) => set("number", e.target.value)} className={input} /></label>
      </div>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <label className="block"><span className={lbl}>Complemento</span><input name="complement" value={a.complement} onChange={(e) => set("complement", e.target.value)} placeholder="opcional" className={input} /></label>
        <label className="block"><span className={lbl}>Bairro</span><input name="district" value={a.district} onChange={(e) => set("district", e.target.value)} className={input} /></label>
      </div>
      <div className="grid gap-x-4 sm:grid-cols-[1fr_80px]">
        <label className="block"><span className={lbl}>Cidade</span><input name="city" value={a.city} onChange={(e) => set("city", e.target.value)} className={input} /></label>
        <label className="block"><span className={lbl}>UF</span><input name="state" value={a.state} onChange={(e) => set("state", e.target.value.toUpperCase().slice(0, 2))} className={`${input} uppercase`} /></label>
      </div>
    </div>
  );
}
