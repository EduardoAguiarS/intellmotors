"use client";
import { useState, type InputHTMLAttributes } from "react";
import { centsToInput, maskMoney } from "@/lib/format";

/**
 * Campo de dinheiro com "R$" e máscara ao digitar (estilo maquininha).
 * Envia no formulário o texto formatado ("4.990,00"), que o servidor lê com parseBRL.
 */
export function MoneyInput({
  name, defaultCents, className = "", ...rest
}: { name: string; defaultCents?: number | null } & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "defaultValue" | "value" | "onChange">) {
  const [value, setValue] = useState(defaultCents != null ? centsToInput(defaultCents) : "");
  return (
    <div
      className={`flex items-center rounded-xl border border-line bg-white pl-3.5 transition focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15 ${className}`}
    >
      <span className="text-sm text-muted">R$</span>
      <input
        {...rest}
        name={name}
        value={value}
        onChange={(e) => setValue(maskMoney(e.target.value))}
        inputMode="numeric"
        className="w-full min-w-0 rounded-xl bg-transparent py-2.5 pl-1.5 pr-3.5 text-sm text-ink outline-none disabled:text-muted"
      />
    </div>
  );
}
