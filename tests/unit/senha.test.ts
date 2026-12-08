import { describe, expect, it } from "vitest";
import { passwordProblem } from "@/lib/password";

describe("regra de senha", () => {
  it("aceita senha com letras e números", () => {
    expect(passwordProblem("Bicicleta2026")).toBeNull();
  });
  it("recusa curta, sem número, sem letra e as óbvias", () => {
    expect(passwordProblem("abc12")).toMatch(/8 caracteres/);
    expect(passwordProblem("somenteletras")).toMatch(/letras e números/);
    expect(passwordProblem("12345678")).toMatch(/letras e números/);
    expect(passwordProblem("senha123")).toMatch(/fácil/);
  });
  it("recusa com o e-mail ou o CPF", () => {
    expect(passwordProblem("eduardo2026", { email: "eduardo@x.com" })).toMatch(/e-mail/);
    expect(passwordProblem("abc5299822", { cpf: "529.982.247-25" })).toMatch(/CPF/);
  });
});
