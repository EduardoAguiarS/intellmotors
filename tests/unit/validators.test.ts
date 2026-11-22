import { describe, expect, it } from "vitest";
import { isValidCpf, isValidPhone, isoToBr, maskCpf, maskDate, maskPhone, parseBirth } from "@/lib/validators";

// Validações de dados pessoais (src/lib/validators.ts): cadastro e checkout.

describe("CPF", () => {
  it("aceita CPF válido, com ou sem máscara", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224725")).toBe(true);
  });

  it("recusa dígito verificador errado, repetidos e tamanho errado", () => {
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("123")).toBe(false);
  });

  it("maskCpf", () => {
    expect(maskCpf("52998224725")).toBe("529.982.247-25");
    expect(maskCpf("529982")).toBe("529.982");
  });
});

describe("telefone", () => {
  it("aceita celular (11 dígitos) e fixo (10 dígitos) com DDD", () => {
    expect(isValidPhone("(18) 99766-4152")).toBe(true);
    expect(isValidPhone("(18) 3271-1234")).toBe(true);
  });

  it("recusa DDD inválido e número curto", () => {
    expect(isValidPhone("(01) 99999-9999")).toBe(false);
    expect(isValidPhone("1899766")).toBe(false);
  });

  it("maskPhone", () => {
    expect(maskPhone("18997664152")).toBe("(18) 99766-4152");
    expect(maskPhone("1832711234")).toBe("(18) 3271-1234");
    expect(maskPhone("1")).toBe("(1");
    expect(maskPhone("")).toBe("");
  });
});

describe("data de nascimento", () => {
  it("25/12/1990 → 1990-12-25", () => {
    expect(parseBirth("25/12/1990")).toBe("1990-12-25");
  });

  it("recusa data que não existe, antes de 1900, no futuro e formato errado", () => {
    expect(parseBirth("31/02/2000")).toBeNull();
    expect(parseBirth("01/01/1899")).toBeNull();
    expect(parseBirth("01/01/2999")).toBeNull();
    expect(parseBirth("1990-12-25")).toBeNull();
  });

  it("isoToBr e maskDate", () => {
    expect(isoToBr("1990-12-25")).toBe("25/12/1990");
    expect(isoToBr(null)).toBe("");
    expect(maskDate("25121990")).toBe("25/12/1990");
    expect(maskDate("2512")).toBe("25/12");
  });
});
