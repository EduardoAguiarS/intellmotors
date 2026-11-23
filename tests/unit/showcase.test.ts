import { describe, expect, it } from "vitest";
import { inShowcase } from "@/lib/showcase";

// Vitrine da home (ROADMAP M1): esgotado na loja escolhida não aparece.

describe("inShowcase", () => {
  it("tira os esgotados e mantém a ordem dos outros", () => {
    const ps = [
      { slug: "a", soldOut: false },
      { slug: "b", soldOut: true },
      { slug: "c", soldOut: false },
    ];
    expect(inShowcase(ps).map((p) => p.slug)).toEqual(["a", "c"]);
  });

  it("tudo esgotado = vitrine vazia (a seção some)", () => {
    expect(inShowcase([{ soldOut: true }, { soldOut: true }])).toEqual([]);
  });
});
