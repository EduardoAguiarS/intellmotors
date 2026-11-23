import { describe, expect, it } from "vitest";
import {
  brl,
  centsToInput,
  fmtDate,
  fmtDateTime,
  fmtDayTime,
  maskMoney,
  parseBRL,
  parseIntField,
  slugify,
} from "@/lib/format";

// Formatação (src/lib/format.ts): dinheiro, datas SEMPRE no horário de Brasília, campos e slugs.

describe("dinheiro", () => {
  it("brl: centavos → R$ 4.490,00", () => {
    expect(brl(449000)).toMatch(/^R\$\s4\.490,00$/);
  });

  it("centsToInput: para preencher campos", () => {
    expect(centsToInput(499000)).toBe("4.990,00");
    expect(centsToInput(0)).toBe("0,00");
    expect(centsToInput(null)).toBe("");
  });

  it.each([
    ["4990", 499000],
    ["4.990", 499000], // ponto como milhar = quatro mil
    ["4.990,00", 499000],
    ["4990,5", 499050],
    ["R$ 4.990,00", 499000],
    ["4990.00", 499000],
    ["1.500", 150000],
    ["1.5", 150],
  ])("parseBRL(%s) = %i centavos", (texto, centavos) => {
    expect(parseBRL(texto)).toBe(centavos);
  });

  it("parseBRL: vazio → null; inválido → NaN", () => {
    expect(parseBRL("")).toBeNull();
    expect(parseBRL(null)).toBeNull();
    expect(parseBRL("abc")).toBeNaN();
  });

  it("maskMoney: estilo maquininha", () => {
    expect(maskMoney("4")).toBe("0,04");
    expect(maskMoney("499000")).toBe("4.990,00");
    expect(maskMoney("0")).toBe("0,00");
    expect(maskMoney("")).toBe("");
  });
});

describe("datas no horário de Brasília (servidor da Vercel roda em UTC)", () => {
  it("10:55 UTC = 07:55 em Brasília", () => {
    expect(fmtDateTime("2026-10-28T10:55:00Z")).toBe("28/10/2026, 07:55");
    expect(fmtDayTime("2026-10-28T10:55:00Z")).toBe("28/10, 07:55");
  });

  it("02:00 UTC ainda é o dia anterior em Brasília", () => {
    expect(fmtDate("2026-10-28T02:00:00Z")).toBe("27/10/2026");
  });

  it("vazio usa o texto padrão", () => {
    expect(fmtDateTime(null)).toBe("—");
    expect(fmtDate("", "sem data")).toBe("sem data");
  });
});

describe("campos e slugs", () => {
  it("parseIntField: vazio → padrão; inválido → NaN", () => {
    expect(parseIntField("", 7)).toBe(7);
    expect(parseIntField("3", 7)).toBe(3);
    expect(parseIntField("-1", 7)).toBeNaN();
    expect(parseIntField("2.5", 7)).toBeNaN();
  });

  it("slugify: sem acentos, minúsculo, com hífens", () => {
    expect(slugify("Patinete Elétrico Kugoo G2 Pro 800W")).toBe("patinete-eletrico-kugoo-g2-pro-800w");
    expect(slugify("  --Olá, Mundo!--  ")).toBe("ola-mundo");
  });

  it("slugify: no máximo 80 caracteres", () => {
    expect(slugify("a".repeat(200))).toHaveLength(80);
  });
});
