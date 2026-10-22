"use client";
import { useState } from "react";
import { inputCls } from "./ui";

type Opt = { id: string; name: string };

export function CouponScopeFields({
  defaultScope = "all", defaultCategory = "", defaultProduct = "", categories, products,
}: {
  defaultScope?: "all" | "category" | "product";
  defaultCategory?: string;
  defaultProduct?: string;
  categories: Opt[];
  products: Opt[];
}) {
  const [scope, setScope] = useState(defaultScope);
  const options = [
    { id: "all", label: "Todos os produtos" },
    { id: "category", label: "Uma categoria" },
    { id: "product", label: "Um produto" },
  ] as const;

  return (
    <div>
      <span className="mb-1.5 mt-3.5 block text-[13px] font-semibold text-ink-2">Vale para</span>
      <div className="grid gap-2 sm:grid-cols-3">
        {options.map((o) => (
          <label
            key={o.id}
            className={`flex items-center gap-2 rounded-xl border-[1.5px] px-3 py-2.5 text-sm transition ${
              scope === o.id ? "border-brand bg-brand-50 font-semibold text-brand-700" : "border-line bg-white"
            }`}
          >
            <input type="radio" name="scope" value={o.id} checked={scope === o.id} onChange={() => setScope(o.id)} className="h-4 w-4 accent-brand" />
            {o.label}
          </label>
        ))}
      </div>

      {scope === "category" && (
        <select name="category_id" required defaultValue={defaultCategory} className={`${inputCls} mt-2.5`}>
          <option value="" disabled>Escolha a categoria…</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      {scope === "product" && (
        <select name="product_id" required defaultValue={defaultProduct} className={`${inputCls} mt-2.5`}>
          <option value="" disabled>Escolha o produto…</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      <span className="mt-1.5 flex gap-1.5 text-xs text-muted">
        <span>💡</span>
        <span>
          {scope === "all"
            ? "Desconto sobre todos os produtos do carrinho (nunca sobre a entrega)."
            : "Desconto só sobre os itens elegíveis. O pedido mínimo também conta só esses itens."}
        </span>
      </span>
    </div>
  );
}
