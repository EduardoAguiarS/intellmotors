import { describe, expect, it } from "vitest";
import { pendingLabel, pendingOf, type PendingInput } from "@/lib/pending";

const base = (over: Partial<PendingInput> = {}): PendingInput => ({
  quoteOnly: false,
  hasPhoto: true,
  variants: [{ id: "a", active: true, price_cents: 10000, stock: 3 }],
  neverStocked: new Set(),
  costMissing: new Set(),
  ...over,
});

describe("pendências do cadastro", () => {
  it("produto completo não tem pendência", () => {
    expect(pendingOf(base())).toEqual([]);
  });

  it("recém-fotografado: sem preço e estoque nunca lançado", () => {
    const r = pendingOf(base({ variants: [{ id: "a", active: true, price_cents: 0, stock: 0 }], neverStocked: new Set(["a"]) }));
    expect(r).toEqual(["preço", "estoque"]);
    expect(pendingLabel(r)).toBe("Falta: preço e estoque");
  });

  it("esgotado depois de vender não é pendência de estoque", () => {
    expect(pendingOf(base({ variants: [{ id: "a", active: true, price_cents: 10000, stock: 0 }] }))).toEqual([]);
  });

  it("kit só orçamento: só a foto conta (sem preço, sem estoque próprio e sem custo é normal)", () => {
    const kit = { quoteOnly: true, variants: [{ id: "a", active: true, price_cents: 0, stock: 0 }], neverStocked: new Set(["a"]) };
    expect(pendingOf(base(kit))).toEqual([]);
    expect(pendingOf(base({ ...kit, hasPhoto: false }))).toEqual(["foto"]);
  });

  it("variação desativada não conta", () => {
    const variants = [
      { id: "a", active: true, price_cents: 10000, stock: 2 },
      { id: "b", active: false, price_cents: 0, stock: 0 },
    ];
    expect(pendingOf(base({ variants, neverStocked: new Set(["b"]) }))).toEqual([]);
  });

  it("custo só conta para quem vê custo e só no que tem saldo", () => {
    expect(pendingOf(base({ costMissing: new Set(["a"]) }))).toEqual(["custo"]);
    expect(pendingOf(base({ costMissing: null }))).toEqual([]);
    expect(pendingOf(base({ costMissing: new Set(["a"]), variants: [{ id: "a", active: true, price_cents: 1, stock: 0 }] }))).toEqual([]);
  });

  it("sem foto e rótulo com três itens", () => {
    const r = pendingOf(base({ hasPhoto: false, variants: [{ id: "a", active: true, price_cents: 0, stock: 0 }], neverStocked: new Set(["a"]) }));
    expect(pendingLabel(r)).toBe("Falta: preço, foto e estoque");
  });
});
