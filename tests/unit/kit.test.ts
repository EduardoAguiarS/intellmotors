import { describe, expect, it } from "vitest";
import { computeKitSpecs, partKindOf, specNumber } from "../../src/lib/kit";

const placa620 = { tipo_peca: "placa", potencia_w: 620, comprimento_mm: 2382, largura_mm: 1134 };

describe("kit montado com peças (B2)", () => {
  it("4 placas de 620 W + inversor SAJ 3 kW + cabos = 2,48 kWp, 4 placas, 620 W, 10,8 m²", () => {
    const s = computeKitSpecs([
      { quantity: 4, name: "Placa Hanersun 620 W", specs: placa620 },
      { quantity: 1, name: "Inversor SAJ 3 kW", specs: { tipo_peca: "inversor", potencia_kw: 3 } },
      { quantity: 25, name: "Cabo solar preto 4 mm²", specs: { tipo_peca: "cabo", bitola_mm2: 4 } },
    ]);
    expect(s).toEqual({ placas_qtd: 4, potencia_kwp: 2.48, placa_w: 620, area_m2: 10.8, inversor: "Inversor SAJ 3 kW" });
  });

  it("placas de potências diferentes: não informa a potência da placa", () => {
    const s = computeKitSpecs([
      { quantity: 2, name: "Placa 620", specs: placa620 },
      { quantity: 2, name: "Placa 585", specs: { tipo_peca: "placa", potencia_w: 585 } },
    ]);
    expect(s.placa_w).toBeUndefined();
    expect(s.potencia_kwp).toBe(2.41);
    expect(s.placas_qtd).toBe(4);
  });

  it("vários microinversores aparecem com a quantidade", () => {
    const s = computeKitSpecs([{ quantity: 2, name: "Microinversor 2,25 kW", specs: { tipo_peca: "inversor" } }]);
    expect(s.inversor).toBe("2× Microinversor 2,25 kW");
  });

  it("sem peças (ou sem tipo) não calcula nada", () => {
    expect(computeKitSpecs([])).toEqual({});
    expect(computeKitSpecs([{ quantity: 3, name: "Sem tipo", specs: { potencia_w: 500 } }])).toEqual({});
  });

  it("lê números digitados com vírgula e reconhece o tipo da peça", () => {
    expect(specNumber("2,48")).toBe(2.48);
    expect(specNumber("1.134")).toBe(1134);
    expect(specNumber("")).toBe(0);
    expect(partKindOf({ tipo_peca: "inversor" })).toBe("inversor");
    expect(partKindOf({ tipo_peca: "foguete" })).toBeNull();
  });
});
