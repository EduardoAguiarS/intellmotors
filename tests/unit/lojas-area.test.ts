import { describe, expect, it } from "vitest";
import { storesForArea } from "@/lib/stores";

// Lojas que aparecem no site conforme a área (0061)
const L = (id: string, segment: string | null) => ({ id, segment });
const lojas = [L("pv", "ambos"), L("bt", "mobilidade"), L("pe", "solar"), L("antiga", null)];
const ids = (x: { id: string }[]) => x.map((s) => s.id);

describe("storesForArea", () => {
  it("mobilidade: as de mobilidade e as que atendem as duas", () => {
    expect(ids(storesForArea(lojas, "mobilidade"))).toEqual(["pv", "bt", "antiga"]);
  });
  it("solar: as de solar e as que atendem as duas", () => {
    expect(ids(storesForArea(lojas, "solar"))).toEqual(["pv", "pe", "antiga"]);
  });
  it("nenhuma atende a área: devolve todas (o site nunca fica sem loja)", () => {
    expect(ids(storesForArea([L("bt", "mobilidade")], "solar"))).toEqual(["bt"]);
  });
});
