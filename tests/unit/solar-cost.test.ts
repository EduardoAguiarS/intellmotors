import { describe, expect, it } from "vitest";
import { estimateCost, mergeNeeds, proposalMargin } from "@/lib/solar-cost";

describe("custo estimado do orçamento solar", () => {
  it("junta a mesma peça do kit e do avulso e arredonda para cima", () => {
    const m = mergeNeeds([
      { variant_id: "a", quantity: 2.5 },
      { variant_id: "a", quantity: 1 },
      { variant_id: "b", quantity: 0 },
    ]);
    expect([...m]).toEqual([["a", 4]]);
  });

  it("soma pelo custo médio e conta o que está sem custo", () => {
    const needs = new Map([["a", 4], ["b", 2]]);
    expect(estimateCost(needs, new Map([["a", 1000]]))).toEqual({ costCents: 4000, missing: 1 });
  });

  it("margem sobre o valor da proposta", () => {
    expect(proposalMargin(10000, 7000)).toEqual({ cents: 3000, pct: 30 });
    expect(proposalMargin(5000, 7000)).toEqual({ cents: -2000, pct: -40 });
    expect(proposalMargin(null, 7000)).toBeNull();
    expect(proposalMargin(0, 7000)).toBeNull();
  });
});
