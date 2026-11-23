"use client";
import { useEffect, useState } from "react";
import { specsFor, type SiteArea, type Specs } from "@/lib/products";
import { Field, inputCls } from "./ui";

/**
 * Ficha técnica do produto: os campos mudam com a ÁREA da categoria escolhida (veículo elétrico ou kit solar).
 * Acompanha o seletor de categoria do mesmo formulário (select[name="category_id"]).
 */
export function SpecsFields({
  categories, categoryId, specs,
}: {
  categories: { id: string; area?: string | null }[];
  categoryId: string | null;
  specs: Specs;
}) {
  const areaOf = (id: string | null | undefined): SiteArea => (categories.find((c) => c.id === id)?.area === "solar" ? "solar" : "mobilidade");
  const [area, setArea] = useState<SiteArea>(areaOf(categoryId));

  useEffect(() => {
    const sel = document.querySelector<HTMLSelectElement>('select[name="category_id"]');
    if (!sel) return;
    const onChange = () => setArea(areaOf(sel.value));
    sel.addEventListener("change", onChange);
    return () => sel.removeEventListener("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <p className="mt-2 text-[12.5px] text-muted">
        {area === "solar" ? "☀️ Categoria de energia solar: ficha de kit." : "🛵 Categoria de mobilidade: ficha de veículo."}
      </p>
      <div className="grid gap-x-4 sm:grid-cols-2">
        {specsFor(area).map((s) => (
          <Field key={s.key} label={s.label}>
            <input
              name={`spec_${s.key}`}
              // número decimal com vírgula (4,4); sem separador de milhar, para ser lido de volta igual
              defaultValue={typeof specs[s.key] === "number" ? String(specs[s.key]).replace(".", ",") : (specs[s.key] ?? "")}
              inputMode={s.type === "number" ? "decimal" : undefined}
              placeholder={s.placeholder}
              className={inputCls}
            />
          </Field>
        ))}
      </div>
    </>
  );
}
