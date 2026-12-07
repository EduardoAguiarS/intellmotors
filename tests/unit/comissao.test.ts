import { describe, expect, it } from "vitest";
import { bpToPct, commissionOf, monthRange, pctToBp, shiftMonth, type Comp } from "@/lib/commission";

const comp = (o: Partial<Comp> = {}): Comp => ({ commission_mob_bp: 250, commission_sol_bp: 150, min_kind: "none", min_value: 0, ...o });

describe("comissão (0069)", () => {
  it("sem mínimo: % de cada área sobre as vendas", () => {
    expect(commissionOf({ mobCents: 1000000, solCents: 2000000, count: 2 }, comp()).cents).toBe(25000 + 30000);
  });

  it("mínimo por número de vendas", () => {
    const c = comp({ min_kind: "count", min_value: 3 });
    const r = commissionOf({ mobCents: 1000000, solCents: 0, count: 2 }, c);
    expect(r).toMatchObject({ reached: false, cents: 0, potential: 25000, missing: { kind: "count", value: 1 } });
    expect(commissionOf({ mobCents: 1000000, solCents: 0, count: 3 }, c).cents).toBe(25000);
  });

  it("mínimo por valor vendido (as duas áreas somam)", () => {
    const c = comp({ min_kind: "value", min_value: 5000000 });
    expect(commissionOf({ mobCents: 3000000, solCents: 1000000, count: 9 }, c).missing).toEqual({ kind: "value", value: 1000000 });
    expect(commissionOf({ mobCents: 3000000, solCents: 2000000, count: 1 }, c).reached).toBe(true);
  });

  it("sem cadastro: sem comissão", () => {
    expect(commissionOf({ mobCents: 500, solCents: 500, count: 1 }, null).cents).toBe(0);
  });

  it("lê o % digitado", () => {
    expect(pctToBp("2,5")).toBe(250);
    expect(pctToBp("10")).toBe(1000);
    expect(pctToBp("")).toBe(0);
    expect(pctToBp("abc")).toBeNull();
    expect(pctToBp("101")).toBeNull();
    expect(bpToPct(250)).toBe("2,5");
  });

  it("mês no horário de Brasília e navegação", () => {
    const m = monthRange("2026-02");
    expect(m.start.toISOString()).toBe("2026-02-01T03:00:00.000Z");
    expect(m.end.toISOString()).toBe("2026-03-01T03:00:00.000Z");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(monthRange("2999-01").current).toBe(true);
  });
});
