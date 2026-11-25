import { describe, expect, it } from "vitest";
import { SOLAR_REGIONS, kitQty, localProduction, partSpecRows, partSummary, partWarranty, regionOfUF, regionalProduction } from "@/lib/kit";

describe("página do kit", () => {
  it("resumo da peça por tipo", () => {
    expect(partSummary("placa", { tecnologia: "Bifacial N-Type", potencia_w: 620 })).toBe("Bifacial N-Type | 620 W");
    expect(partSummary("inversor", { tipo_inversor: "Convencional", rede: "220 V monofásico", mppt: 1 })).toBe("Convencional | 220 V monofásico | 1 MPPT");
    expect(partSummary("cabo", { bitola_mm2: 4, cor: "Preto" })).toBe("4 mm² | Preto");
    expect(partSummary(null, null)).toBe("");
  });
  it("garantia da peça", () => {
    expect(partWarranty("placa", { garantia_defeito_anos: 15, garantia_eficiencia_anos: 30 })).toBe("15 anos contra defeito | 30 anos de eficiência");
    expect(partWarranty("inversor", { garantia_anos: 10 })).toBe("Garantia de 10 anos");
    expect(partWarranty("cabo", {})).toBeNull();
  });
  it("ficha sem as garantias", () => {
    const rows = partSpecRows("inversor", { potencia_kw: 3, mppt: 1, garantia_anos: 10 });
    expect(rows.map((r) => r.label)).toEqual(["Potência", "MPPT"]);
    expect(rows[0].value).toBe("3 kW");
  });
  it("quantidade com unidade", () => {
    expect(kitQty(3, "un")).toBe("3");
    expect(kitQty(25, "m")).toBe("25m");
    expect(kitQty(2, "par")).toBe("2 pares");
    expect(kitQty(1, "par")).toBe("1 par");
  });
  it("produção por região: kWp × irradiação × 30 × 80%", () => {
    const r = regionalProduction(1.86);
    expect(r.map((x) => x.name)).toEqual(["Sul", "Sudeste", "Centro-Oeste", "Norte", "Nordeste"]);
    expect(r[0].kwh).toBe(Math.round(1.86 * SOLAR_REGIONS[0].hsp * 30 * 0.8));
    expect(regionalProduction(0)).toEqual([]);
  });
});

describe("produção combinada (0063)", () => {
  const loja = { city: "Presidente Venceslau", state: "SP" };
  it("geração medida tem prioridade", () => {
    expect(localProduction(5, { ...loja, solar_yield_kwh_kwp: 120, solar_irradiance: 5.3 })?.kwh).toBe(600);
  });
  it("sem medida, usa a irradiação da cidade × 30 × 80%", () => {
    const r = localProduction(5, { ...loja, solar_irradiance: 5.3 });
    expect(r?.kwh).toBe(Math.round(5 * 5.3 * 30 * 0.8));
    expect(r?.place).toBe("Presidente Venceslau/SP");
  });
  it("sem nenhuma, não há destaque local", () => {
    expect(localProduction(5, loja)).toBeNull();
  });
  it("região pela UF", () => {
    expect(regionOfUF("SP")).toBe("sudeste");
    expect(regionOfUF("ms")).toBe("centro-oeste");
    expect(regionOfUF("BA")).toBe("nordeste");
    expect(regionOfUF(null)).toBeNull();
  });
});
