"use client";
import { useState, useTransition } from "react";
import { checkCep, type CepResult } from "@/app/(loja)/actions";
import { formatCep } from "@/lib/cep";
import { brl } from "@/lib/format";
import { STORE } from "@/lib/store";

export function CepCheck() {
  const [cep, setCep] = useState("");
  const [res, setRes] = useState<CepResult | null>(null);
  const [pending, start] = useTransition();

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
          🚚 <b>Entregamos no seu CEP</b> · {res.areaName} · {res.feeCents === 0 ? "grátis" : brl(res.feeCents)}
        </div>
      )}
      {res?.ok && !res.served && (
        <div className="mt-2 rounded-xl bg-amber/10 px-3 py-2.5 text-[13px] text-[#6b4300]">
          📍 <b>Ainda não entregamos{res.city ? ` em ${res.city}/${res.state}` : " nesse CEP"}.</b> Você pode retirar grátis na loja
          ({STORE.address}) ou consultar a entrega pelo WhatsApp ao finalizar.
        </div>
      )}
    </div>
  );
}
