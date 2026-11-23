import { describe, expect, it } from "vitest";
import { ALL_SPECS, SOLAR_SPECS, SPECS, specsFor } from "@/lib/products";

// Ficha técnica por área (ROADMAP A2/B2): kits solares têm campos próprios

describe("especificações por área", () => {
  it("nenhuma chave repetida entre veículos e kits (as duas ficam no mesmo campo specs)", () => {
    const keys = ALL_SPECS.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("área solar usa a ficha de kits; mobilidade (ou sem área) usa a de veículos", () => {
    expect(specsFor("solar")).toBe(SOLAR_SPECS);
    expect(specsFor("mobilidade")).toBe(SPECS);
    expect(specsFor(null)).toBe(SPECS);
  });
  it("kit tem potência em kWp e geração em kWh/mês", () => {
    expect(SOLAR_SPECS.map((s) => s.key)).toEqual(expect.arrayContaining(["potencia_kwp", "geracao_kwh_mes"]));
  });
});
