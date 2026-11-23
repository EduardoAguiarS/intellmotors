import { describe, expect, it } from "vitest";
import { formatCep, onlyDigits } from "@/lib/cep";

// CEP (src/lib/cep.ts). A consulta ao ViaCEP (lookupCep) depende de internet e fica fora destes testes.

describe("CEP", () => {
  it("onlyDigits tira tudo que não é número", () => {
    expect(onlyDigits("19400-000")).toBe("19400000");
  });

  it("formatCep: 19400000 → 19400-000", () => {
    expect(formatCep("19400000")).toBe("19400-000");
  });

  it("formatCep: incompleto não ganha hífen antes da hora", () => {
    expect(formatCep("194")).toBe("194");
    expect(formatCep("194000")).toBe("19400-0");
  });

  it("formatCep: corta no oitavo dígito", () => {
    expect(formatCep("19400-000x123")).toBe("19400-000");
  });
});
