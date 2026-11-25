import { describe, expect, it } from "vitest";
import { reportRange } from "@/lib/report-period";

const now = new Date("2026-11-24T15:00:00-03:00");

describe("período dos relatórios", () => {
  it("padrão: este mês até hoje", () => {
    expect(reportRange({}, now)).toMatchObject({ preset: "mes", de: "2026-11-01", ate: "2026-11-24" });
  });
  it("mês anterior inteiro", () => {
    expect(reportRange({ periodo: "mes-anterior" }, now)).toMatchObject({ de: "2026-10-01", ate: "2026-10-31" });
  });
  it("mês anterior em janeiro volta para dezembro do ano anterior", () => {
    expect(reportRange({ periodo: "mes-anterior" }, new Date("2026-01-10T12:00:00-03:00"))).toMatchObject({ de: "2025-12-01", ate: "2025-12-31" });
  });
  it("30 dias contando hoje", () => {
    expect(reportRange({ periodo: "30" }, now)).toMatchObject({ de: "2026-10-26", ate: "2026-11-24" });
  });
  it("datas escolhidas; invertidas caem no padrão", () => {
    expect(reportRange({ de: "2026-09-01", ate: "2026-09-15" }, now)).toMatchObject({ preset: "custom", de: "2026-09-01", ate: "2026-09-15" });
    expect(reportRange({ de: "2026-09-15", ate: "2026-09-01" }, now)).toMatchObject({ preset: "mes" });
  });
  it("início e fim no horário de Brasília", () => {
    const r = reportRange({}, now);
    expect(r.from.toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(r.to.toISOString()).toBe("2026-11-25T02:59:59.999Z");
  });
});
