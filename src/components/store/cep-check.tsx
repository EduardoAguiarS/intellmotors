"use client";
import { useState, useTransition } from "react";
import { checkCep, chooseSiteStore, type CepResult } from "@/app/(loja)/actions";
import { usePathname } from "next/navigation";
import { formatCep } from "@/lib/cep";
import { brl } from "@/lib/format";
import { useSiteContact } from "./site-contact";

/**
 * Calcular entrega na página do produto. Considera as regras do produto (frete grátis / acréscimo)
 * e da área (taxa e "grátis acima de"). O valor final é sempre recalculado no checkout.
 */
export function CepCheck({
  freeShipping = false, extraCents = 0, priceCents, pickupAddress,
}: {
  freeShipping?: boolean;
  extraCents?: number;
  priceCents?: number;
  /** endereço da loja que o site está mostrando (retirada) */
  pickupAddress?: string;
}) {
  const pathname = usePathname();
  const contact = useSiteContact(); // loja que o site está mostrando (para dizer o nome dela)
  const [cep, setCep] = useState("");
  const [res, setRes] = useState<CepResult | null>(null);
  const [pending, start] = useTransition();

  let feeText: string | null = null;
  let freeHint: string | null = null;
  let place: string | null = null;
  if (res?.ok && res.served) {
    // endereço real do CEP (rua · bairro · cidade/UF); sem ViaCEP, o nome da área cadastrada
    const cityUf = res.city ? `${res.city}${res.state ? `/${res.state}` : ""}` : null;
    place = [res.street, res.district, cityUf].filter(Boolean).join(" · ") || res.areaName;
    const reachesFree = res.freeAboveCents != null && priceCents != null && priceCents >= res.freeAboveCents;
    const fee = freeShipping || reachesFree ? 0 : res.feeCents + extraCents;
    feeText = fee === 0 ? "grátis" : brl(fee);
    if (freeShipping) freeHint = "Este produto tem frete grátis.";
    else if (fee > 0 && res.freeAboveCents != null) freeHint = `Grátis em pedidos acima de ${brl(res.freeAboveCents)}.`;
  }

  return (
    <div>
      <h4 className="text-sm font-semibold">Calcular entrega</h4>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => setRes(await checkCep(cep)));
        }}
      >
        <input
          value={cep}
          onChange={(e) => setCep(formatCep(e.target.value))}
          inputMode="numeric"
          placeholder="00000-000"
          className="w-full rounded-xl border border-line px-3.5 py-2.5 text-sm outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
        />
        <button disabled={pending} className="rounded-full border border-line bg-white px-4 text-[13px] font-semibold disabled:opacity-60">
          {pending ? "…" : "OK"}
        </button>
      </form>

      {res && !res.ok && <p className="mt-2 text-[13px] text-red">{res.error}</p>}
      {res?.ok && res.served && (
        <div className="mt-2 rounded-xl bg-green/10 px-3 py-2.5 text-[13px] text-[#0f5132]">
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span>
              🚚 <b>Entregamos no seu CEP</b>
            </span>
            <b className="text-[14px]">{feeText === "grátis" ? "Entrega grátis" : feeText}</b>
          </span>
          {place && <span className="mt-0.5 block text-[#0f5132]/80">{place}</span>}
          {freeHint && <span className="mt-1 block">{freeHint}</span>}
        </div>
      )}
      {res?.ok && !res.served && res.otherStore && (
        // multiloja: esta loja não entrega, mas outra do site entrega nesse CEP
        <div className="mt-2 rounded-xl bg-blue-50 px-3 py-2.5 text-[13px] text-blue-800">
          <span className="block">
            📍 A {contact?.name ?? "loja escolhida"} não entrega{res.city ? ` em ${res.city}` : " nesse CEP"}.
          </span>
          <span className="mt-0.5 block">
            🚚 Mas a <b>{res.otherStore.name}</b> entrega aí, {res.otherStore.feeCents ? `com frete de ${brl(res.otherStore.feeCents)}` : "com frete grátis"}.
          </span>
          <form action={chooseSiteStore} className="mt-2">
            <input type="hidden" name="store" value={res.otherStore.id} />
            <input type="hidden" name="next" value={pathname} />
            <button className="rounded-full bg-blue-700 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-blue-800">
              Comprar na {res.otherStore.name}
            </button>
          </form>
        </div>
      )}
      {res?.ok && !res.served && !res.otherStore && (
        <div className="mt-2 rounded-xl bg-amber/10 px-3 py-2.5 text-[13px] text-[#6b4300]">
          📍 <b>Ainda não entregamos{res.city ? ` em ${res.city}/${res.state}` : " nesse CEP"}.</b> Você pode retirar grátis na loja
          {pickupAddress ? `(${pickupAddress}) ` : ""}ou consultar a entrega pelo WhatsApp ao finalizar.
        </div>
      )}
    </div>
  );
}
