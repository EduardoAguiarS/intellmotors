"use client";
import { useEffect, useState } from "react";
import { specsFor, type SiteArea, type Specs } from "@/lib/products";
import { PART_KINDS, PART_SPECS, partKindOf, type PartKind } from "@/lib/kit";
import { Field, inputCls } from "./ui";

type Mode = SiteArea | "peca";
type Cat = { id: string; area?: string | null; site_visible?: boolean | null };

/**
 * Ficha técnica do produto: os campos mudam com a categoria escolhida: veículo elétrico (mobilidade), kit solar ou PEÇA
 * (categoria fora do site, ROADMAP B2). Na peça, a ficha segue o tipo (placa, inversor, cabo…).
 * Acompanha o seletor de categoria do mesmo formulário (select[name="category_id"]).
 */
export function SpecsFields({ categories, categoryId, specs }: { categories: Cat[]; categoryId: string | null; specs: Specs }) {
  const modeOf = (id: string | null | undefined): Mode => {
    const c = categories.find((x) => x.id === id);
    if (c?.site_visible === false) return "peca";
    return c?.area === "solar" ? "solar" : "mobilidade";
  };
  const [mode, setMode] = useState<Mode>(modeOf(categoryId));
  const [kind, setKind] = useState<PartKind>(partKindOf(specs) ?? "placa");

  useEffect(() => {
    const sel = document.querySelector<HTMLSelectElement>('select[name="category_id"]');
    if (!sel) return;
    const onChange = () => setMode(modeOf(sel.value));
    sel.addEventListener("change", onChange);
    return () => sel.removeEventListener("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // número decimal com vírgula (4,4); sem separador de milhar, para ser lido de volta igual
  const show = (key: string) => (typeof specs[key] === "number" ? String(specs[key]).replace(".", ",") : (specs[key] ?? ""));
  const fields = mode === "peca" ? PART_SPECS[kind] : specsFor(mode);

  return (
    <>
      <p className="mt-2 text-[12.5px] text-muted">
        {mode === "peca"
          ? "🔩 Peça (categoria fora do site): ficha da peça, usada para montar os kits."
          : mode === "solar"
            ? "☀️ Categoria de energia solar: ficha de kit."
            : "🛵 Categoria de mobilidade: ficha de veículo."}
      </p>
      {mode === "peca" && (
        <Field label="Tipo de peça">
          <select name="spec_tipo_peca" value={kind} onChange={(e) => setKind(e.target.value as PartKind)} className={inputCls}>
            {PART_KINDS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.icon} {k.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="grid gap-x-4 sm:grid-cols-2">
        {fields.map((s) => (
          <Field key={mode + kind + s.key} label={s.label}>
            <input
              name={"spec_" + s.key}
              defaultValue={show(s.key)}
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
