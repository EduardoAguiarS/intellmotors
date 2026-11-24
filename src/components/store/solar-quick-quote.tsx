"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SOLAR_CUSTOMER_TYPES, type SolarCustomerType } from "@/lib/solar";

/** "Peça o seu orçamento em 1 minuto": tipo de imóvel + valor da conta → formulário completo já preenchido. */
export function SolarQuickQuote() {
  const router = useRouter();
  const [type, setType] = useState<SolarCustomerType | null>(null);
  const [value, setValue] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const q = new URLSearchParams();
        if (type) q.set("tipo", type);
        if (value.trim()) q.set("valor", value.trim());
        router.push(`/energia-solar/orcamento${q.size ? `?${q}` : ""}`);
      }}
      className="rounded-[28px] bg-white p-6 shadow-[0_24px_60px_-30px_rgba(20,22,26,.35)] sm:p-8"
    >
      <span className="text-[13px] font-bold uppercase tracking-wide text-brand-700">☀️ Orçamento sem compromisso</span>
      <h2 className="font-display mt-1 text-[clamp(24px,3vw,32px)] font-semibold leading-tight">Peça o seu orçamento em 1 minuto</h2>
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SOLAR_CUSTOMER_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setType(t.id)}
            className={`flex flex-col items-center gap-1 rounded-2xl border-[1.5px] px-3 py-3.5 text-center text-[14px] transition ${
              type === t.id ? "border-brand bg-brand-50 font-semibold text-brand-700" : "border-line hover:border-[#c7c7cc]"
            }`}
          >
            <span className="text-[24px] leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="flex flex-1 items-center rounded-xl border border-line bg-white pl-4 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
          <span className="text-[15px] text-muted">R$</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d,.]/g, "").slice(0, 10))}
            inputMode="decimal"
            placeholder="Valor médio da sua conta de luz"
            aria-label="Valor médio da conta de luz"
            className="w-full rounded-xl bg-transparent px-2 py-3 text-[15px] outline-none"
          />
        </label>
        <button className="rounded-full bg-brand px-7 py-3 text-[16px] font-semibold text-on-brand transition hover:brightness-110">Continuar</button>
      </div>
      <p className="mt-3 text-[12.5px] text-muted">Na próxima tela você envia a foto da conta (opcional) e os seus dados.</p>
    </form>
  );
}
