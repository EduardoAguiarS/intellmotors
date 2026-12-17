import { describe, expect, it } from "vitest";
import { durationLabel, median, staleStock, type StockAgeRow } from "@/lib/report-stats";

const H = 3_600_000;
const D = 24 * H;

describe("mediana e duração", () => {
  it("mediana ignora o caso fora da curva", () => {
    expect(median([])).toBeNull();
    expect(median([5])).toBe(5);
    expect(median([1, 2, 100])).toBe(2);
    expect(median([1, 3, 2, 4])).toBe(2.5);
  });

  it("duração em texto curto", () => {
    expect(durationLabel(null)).toBe("—");
    expect(durationLabel(20 * 60_000)).toBe("menos de 1 h");
    expect(durationLabel(5 * H)).toBe("5 h");
    expect(durationLabel(D + 3 * H)).toBe("1 dia e 3 h");
    expect(durationLabel(2 * D)).toBe("2 dias");
    expect(durationLabel(12 * D + 5 * H)).toBe("12 dias");
  });
});

describe("estoque parado", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  const ago = (d: number) => new Date(now.getTime() - d * D).toISOString();
  const row = (o: Partial<StockAgeRow>): StockAgeRow => ({
    variant_id: "v", store_id: "s", available: 2, first_in_at: ago(100), last_sale_at: null, avg_cost_cents: 1000, ...o,
  });

  it("nunca vendeu e está há mais de 60 dias: parado", () => {
    const [r] = staleStock([row({})], now);
    expect(r.idleDays).toBe(100);
    expect(r.neverSold).toBe(true);
  });

  it("vendeu nos últimos 60 dias ou chegou há pouco: não está parado", () => {
    expect(staleStock([row({ last_sale_at: ago(10) })], now)).toEqual([]);
    expect(staleStock([row({ first_in_at: ago(20) })], now)).toEqual([]);
    expect(staleStock([row({ first_in_at: null })], now)).toEqual([]);
  });

  it("última venda antiga conta os dias desde ela, e ordena do mais parado", () => {
    const out = staleStock([row({ variant_id: "a", last_sale_at: ago(70) }), row({ variant_id: "b" })], now);
    expect(out.map((r) => [r.variant_id, r.idleDays])).toEqual([["b", 100], ["a", 70]]);
  });
});
