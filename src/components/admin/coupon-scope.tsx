"use client";
import { useState } from "react";
import { inputCls } from "./ui";
import { MoneyInput } from "./money-input";

type Opt = { id: string; name: string };
type ProductOpt = Opt & { variants: Opt[] };

const lbl = "mb-1.5 mt-3.5 block text-[13px] font-semibold text-ink-2";

/** Tipo (% ou R$) + valor, com o campo certo para cada tipo. */
export function CouponValueFields({ defaultKind = "percent", defaultValue }: { defaultKind?: "percent" | "fixed"; defaultValue?: number }) {
  const [kind, setKind] = useState(defaultKind);
  return (
    <div className="grid gap-x-4 sm:grid-cols-2">
      <label className="block">
        <span className={lbl}>Tipo <span className="text-red">*</span></span>
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as "percent" | "fixed")} className={inputCls}>
          <option value="percent">Porcentagem (%)</option>
          <option value="fixed">Valor fixo (R$)</option>
        </select>
      </label>
      <label className="block">
        <span className={lbl}>{kind === "percent" ? "Porcentagem" : "Valor do desconto"} <span className="text-red">*</span></span>
        {kind === "percent" ? (
          <div className="flex items-center rounded-xl border border-line bg-white pr-3.5 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15">
            <input
              key="pct"
              name="value"
              required
              inputMode="numeric"
              defaultValue={defaultKind === "percent" && defaultValue ? String(defaultValue) : ""}
              placeholder="15"
              className="w-full rounded-xl bg-transparent px-3.5 py-2.5 text-sm outline-none"
            />
            <span className="text-sm text-muted">%</span>
          </div>
        ) : (
          <MoneyInput key="brl" name="value" required defaultCents={defaultKind === "fixed" ? defaultValue : null} placeholder="200,00" />
        )}
      </label>
    </div>
  );
}

export function CouponScopeFields({
  defaultScope = "all", defaultCategory = "", defaultProduct = "", defaultVariant = "", categories, products,
  binhoProducts = [], ownerName = "Binho",
}: {
  defaultScope?: "all" | "category" | "product" | "binho";
  defaultCategory?: string;
  defaultProduct?: string;
  defaultVariant?: string;
  categories: Opt[];
  products: ProductOpt[];
  /** produtos marcados como "Escolha do Binho" hoje (só para mostrar a lista) */
  binhoProducts?: string[];
  ownerName?: string;
}) {
  const [scope, setScope] = useState(defaultScope);
  const [productId, setProductId] = useState(defaultProduct);
  const variants = products.find((p) => p.id === productId)?.variants ?? [];
  const options = [
    { id: "all", label: "Todos os produtos" },
    { id: "category", label: "Uma categoria" },
    { id: "product", label: "Um produto / SKU" },
    { id: "binho", label: `★ Escolha do ${ownerName}` },
  ] as const;

  return (
    <div>
      <span className={lbl}>Vale para</span>
      <div className="grid gap-2 sm:grid-cols-2">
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
        <div className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_180px]">
          <select name="product_id" required value={productId} onChange={(e) => setProductId(e.target.value)} className={inputCls}>
            <option value="" disabled>Escolha o produto…</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select name="variant_id" key={productId} defaultValue={productId === defaultProduct ? defaultVariant : ""} className={inputCls} disabled={variants.length <= 1}>
            <option value="">Todas as variações</option>
            {variants.map((v) => <option key={v.id} value={v.id}>Só {v.name}</option>)}
          </select>
        </div>
      )}
      {scope === "binho" && (
        <div className="mt-2.5 rounded-xl border border-[#F2C25A]/60 bg-[#FFF8E6] px-3.5 py-3 text-[13px]">
          {binhoProducts.length ? (
            <>
              <b className="text-[#8C5508]">
                Hoje são {binhoProducts.length} produto{binhoProducts.length > 1 ? "s" : ""}:
              </b>
              <span className="mt-1 block text-ink-2">{binhoProducts.join(" · ")}</span>
            </>
          ) : (
            <span className="text-[#8C5508]">
              Nenhum produto marcado ainda. Marque em Produtos → editar → “Escolha do {ownerName}”.
            </span>
          )}
        </div>
      )}
      <span className="mt-1.5 flex gap-1.5 text-xs text-muted">
        <span>💡</span>
        <span>
          {scope === "binho"
            ? `Vale para todos os produtos com o selo, inclusive os que forem marcados depois. Desmarcou o selo, o produto sai do cupom.`
            : scope === "all"
            ? "Desconto sobre todos os produtos do carrinho (nunca sobre a entrega)."
            : scope === "product"
              ? "Escolha uma variação para o cupom valer só para aquele SKU (ex.: só o Vermelho). O mínimo conta só os itens elegíveis."
              : "Desconto só sobre os itens da categoria. O pedido mínimo também conta só esses itens."}
        </span>
      </span>
    </div>
  );
}
