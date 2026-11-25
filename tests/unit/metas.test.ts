import { describe, expect, it } from "vitest";
import { goalProgress, monthInfo } from "@/lib/goals";

const now = new Date("2026-11-10T12:00:00-03:00"); // dia 10 de um mês de 30 dias

describe("metas do mês", () => {
  it("mês no horário de Brasília", () => {
    const m = monthInfo(now);
    expect(m).toMatchObject({ day: 10, daysInMonth: 30 });
    expect(m.start.toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
  it("ritmo e previsão abaixo da meta", () => {
    const g = goalProgress(10000, 50000, now);
    expect(g).toMatchObject({ pct: 0.2, projected: 30000, remaining: 40000, daysLeft: 21, onTrack: false });
    expect(g.perDay).toBe(Math.ceil(40000 / 21));
  });
  it("meta batida", () => {
    expect(goalProgress(60000, 50000, now)).toMatchObject({ remaining: 0, onTrack: true });
  });
  it("sem meta: só a previsão", () => {
    expect(goalProgress(10000, null, now)).toMatchObject({ goal: null, pct: null, projected: 30000 });
  });
});
