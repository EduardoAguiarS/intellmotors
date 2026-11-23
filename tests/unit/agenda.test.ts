import { describe, expect, it } from "vitest";
import { addDays, dayKey, durationOf, fromLocalInput, monthGrid, rangeOf, shiftMonth, toLocalInput, weekStart } from "@/lib/agenda";

// Agenda (ROADMAP B4): dias e horários sempre no fuso de Brasília

describe("dias em Brasília", () => {
  it("23h de Brasília ainda é o mesmo dia (mesmo já sendo o dia seguinte em UTC)", () => {
    expect(dayKey(new Date("2026-11-24T02:00:00Z"))).toBe("2026-11-23");
  });
  it("semana começa na segunda", () => {
    expect(weekStart("2026-11-26")).toBe("2026-11-23"); // quinta → segunda
    expect(weekStart("2026-11-23")).toBe("2026-11-23");
    expect(weekStart("2026-11-29")).toBe("2026-11-23"); // domingo → segunda anterior
  });
  it("soma dias atravessando o mês", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
  });
  it("mês: 42 dias começando na segunda antes do dia 1º; navegar de mês em mês", () => {
    const g = monthGrid("2026-11-15");
    expect(g).toHaveLength(42);
    expect(g[0]).toBe("2026-10-26");
    expect(shiftMonth("2026-11-30", 1).slice(0, 7)).toBe("2026-12");
    expect(shiftMonth("2026-01-10", -1).slice(0, 7)).toBe("2025-12");
  });
  it("intervalo da semana: 00:00 da segunda até 00:00 da segunda seguinte (Brasília)", () => {
    const r = rangeOf(["2026-11-23", "2026-11-29"]);
    expect(r.start.toISOString()).toBe("2026-11-23T03:00:00.000Z");
    expect(r.end.toISOString()).toBe("2026-11-30T03:00:00.000Z");
  });
});

describe("campo de data e hora", () => {
  it("lê o horário digitado como horário de Brasília e volta igual", () => {
    const d = fromLocalInput("2026-11-25T08:00")!;
    expect(d.toISOString()).toBe("2026-11-25T11:00:00.000Z");
    expect(toLocalInput(d)).toBe("2026-11-25T08:00");
  });
  it("recusa valor incompleto", () => {
    expect(fromLocalInput("2026-11-25")).toBeNull();
    expect(fromLocalInput("")).toBeNull();
  });
  it("duração mais próxima da lista", () => {
    const s = new Date("2026-11-25T11:00:00Z");
    expect(durationOf(s, new Date(+s + 3 * 3600_000))).toBe(3);
    expect(durationOf(s, new Date(+s + 5 * 3600_000))).toBe(4);
  });
});
