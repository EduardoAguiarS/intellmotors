import { describe, expect, it } from "vitest";
import { loginHref } from "@/lib/login-next";

describe("entrar e voltar para onde estava", () => {
  it("leva a página atual (com os filtros) no next", () => {
    expect(loginHref("/energia-solar")).toBe("/entrar?next=%2Fenergia-solar");
    expect(loginHref("/catalogo?categoria=bikes")).toBe("/entrar?next=%2Fcatalogo%3Fcategoria%3Dbikes");
  });

  it("na home, no login e em endereço estranho, não leva next", () => {
    expect(loginHref("/")).toBe("/entrar");
    expect(loginHref("/entrar?modo=cadastro")).toBe("/entrar");
    expect(loginHref("/auth/callback")).toBe("/entrar");
    expect(loginHref("//site-falso.com")).toBe("/entrar");
    expect(loginHref(null)).toBe("/entrar");
  });
});
