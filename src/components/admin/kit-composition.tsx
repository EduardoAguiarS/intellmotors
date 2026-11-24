import Link from "next/link";
import { KIT_UNITS, PART_KINDS, computeKitSpecs, partKindOf, type KitLine } from "@/lib/kit";
import { Card, Hint, Section, btn, inputCls } from "./ui";
import { SubmitButton } from "./submit-button";
import { removeKitItem, saveKitItem } from "@/app/admin/produtos/kit-actions";

export type KitItemRow = { part_id: string; quantity: number; unit: string; part: { id: string; name: string; code: number; specs: unknown } | null };
export type PartOption = { id: string; name: string; code: number; specs: unknown };

const kindLabel = (specs: unknown) => {
  const k = PART_KINDS.find((p) => p.id === partKindOf(specs));
  return k ? k.icon + " " + k.label : "📦 Sem tipo";
};
const unitLabel = (u: string) => KIT_UNITS.find((x) => x.id === u)?.label ?? u;
const fmt = (n: number) => String(n).replace(".", ",");

/** Composição do kit solar (ROADMAP B2): as peças que vêm nele. A ficha do kit é calculada a partir delas. */
export function KitComposition({ kitId, items, parts, canWrite }: { kitId: string; items: KitItemRow[]; parts: PartOption[]; canWrite: boolean }) {
  const lines: KitLine[] = items.map((i) => ({ quantity: Number(i.quantity), name: i.part?.name ?? "", specs: (i.part?.specs ?? null) as Record<string, unknown> | null }));
  const c = computeKitSpecs(lines);
  const used = new Set(items.map((i) => i.part_id));
  const free = parts.filter((p) => !used.has(p.id));
  const summary = [
    c.potencia_kwp ? fmt(Number(c.potencia_kwp)) + " kWp" : null,
    c.placas_qtd ? c.placas_qtd + " placas" + (c.placa_w ? " de " + c.placa_w + " W" : "") : null,
    c.inversor ? "Inversor: " + c.inversor : null,
    c.area_m2 ? "≈ " + fmt(Number(c.area_m2)) + " m² de telhado" : null,
  ].filter((s): s is string => !!s);
  const noKind = free.filter((p) => !partKindOf(p.specs));

  return (
    <Card className="mt-5 p-6">
      <div id="composicao" className="scroll-mt-24" />
      <Section
        first
        title="Composição do kit"
        desc="As peças que vêm no kit. A potência, as placas, o inversor e a área no telhado da ficha são calculados a partir delas (a geração estimada continua digitada)."
      >
        {summary.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {summary.map((s) => (
              <span key={s} className="rounded-full bg-brand-50 px-3 py-1 text-[13px] font-semibold text-brand-700">
                {s}
              </span>
            ))}
          </div>
        )}

        {items.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nenhuma peça ainda. Enquanto o kit não tiver peças, a ficha continua a digitada.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="rtable w-full text-sm">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted">
                  <th className="px-3 py-2 font-semibold">Peça</th>
                  <th className="px-3 py-2 font-semibold">Tipo</th>
                  <th className="px-3 py-2 font-semibold">Quantidade</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.part_id} className="border-t border-line-2">
                    <td data-main className="px-3 py-2.5">
                      <Link href={"/admin/produtos/" + i.part_id} className="font-semibold hover:underline">
                        {i.part?.name ?? "Peça"}
                      </Link>
                      {i.part && <span className="block text-xs text-muted">Cód. {i.part.code}</span>}
                    </td>
                    <td data-label="Tipo" className="px-3 py-2.5">
                      {kindLabel(i.part?.specs)}
                    </td>
                    <td data-label="Quantidade" className="px-3 py-2.5">
                      {canWrite ? (
                        <form action={saveKitItem.bind(null, kitId)} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="part_id" value={i.part_id} />
                          <input name="quantity" defaultValue={fmt(Number(i.quantity))} inputMode="decimal" aria-label="Quantidade" className={inputCls + " w-20"} />
                          <select name="unit" defaultValue={i.unit} aria-label="Unidade" className={inputCls + " w-32"}>
                            {KIT_UNITS.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.label}
                              </option>
                            ))}
                          </select>
                          <SubmitButton className={btn("default", "sm")}>Salvar</SubmitButton>
                        </form>
                      ) : (
                        fmt(Number(i.quantity)) + " " + unitLabel(i.unit)
                      )}
                    </td>
                    <td data-actions className="px-3 py-2.5 text-right">
                      {canWrite && (
                        <form action={removeKitItem.bind(null, kitId, i.part_id)}>
                          <SubmitButton confirm={"Tirar " + (i.part?.name ?? "a peça") + " do kit?"} className={btn("ghost", "sm")}>
                            Tirar
                          </SubmitButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {canWrite &&
          (free.length ? (
            <form action={saveKitItem.bind(null, kitId)} className="mt-4 grid items-end gap-3 rounded-2xl border border-line-2 bg-bg/60 p-4 sm:grid-cols-[1fr_110px_160px_auto]">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Peça</span>
                <select name="part_id" required defaultValue="" className={inputCls}>
                  <option value="" disabled>
                    Escolha…
                  </option>
                  {PART_KINDS.map((k) => {
                    const ps = free.filter((p) => partKindOf(p.specs) === k.id);
                    return ps.length ? (
                      <optgroup key={k.id} label={k.icon + " " + k.label}>
                        {ps.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (cód. {p.code})
                          </option>
                        ))}
                      </optgroup>
                    ) : null;
                  })}
                  {noKind.length > 0 && (
                    <optgroup label="📦 Sem tipo">
                      {noKind.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (cód. {p.code})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Quantidade</span>
                <input name="quantity" required inputMode="decimal" placeholder="4" className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-semibold text-ink-2">Unidade</span>
                <select name="unit" defaultValue="un" className={inputCls}>
                  {KIT_UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </label>
              <SubmitButton className={btn("primary", "sm")}>+ Adicionar</SubmitButton>
            </form>
          ) : (
            <Hint>
              Para montar o kit, cadastre as peças em{" "}
              <Link href="/admin/produtos?tipo=pecas" className="font-semibold underline">
                Peças e materiais
              </Link>{" "}
              (categoria Peças solares).
            </Hint>
          ))}
      </Section>
    </Card>
  );
}
