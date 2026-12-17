import { describe, expect, it } from "vitest";
import { ADMIN_NAV, TOGGLABLE_NAV, menuKey, offPathFor } from "@/lib/admin-nav";

/* Gerenciador de menu (0082): qual tela fica desligada com os itens escondidos. */

const off = (...keys: string[]) => new Set(keys);

describe("gerenciador de menu", () => {
  it("nada desligado: nenhuma tela bloqueada", () => {
    expect(offPathFor("/admin/cupons", off())).toBeNull();
  });

  it("item desligado bloqueia a tela e as telas de dentro dela", () => {
    const k = off("mobilidade:/admin/cupons");
    expect(offPathFor("/admin/cupons", k)?.label).toBe("Cupons");
    expect(offPathFor("/admin/cupons/novo", k)?.label).toBe("Cupons");
  });

  it("tela que está em mais de uma área só fecha com todas desligadas", () => {
    expect(offPathFor("/admin/relatorios", off("solar:/admin/relatorios", "mobilidade:/admin/relatorios"))).toBeNull();
    expect(
      offPathFor("/admin/relatorios", off("solar:/admin/relatorios", "mobilidade:/admin/relatorios", "geral:/admin/relatorios")),
    ).not.toBeNull();
    // Kits (Solar) desligado não fecha Produtos (Mobilidade): mesma tela
    expect(offPathFor("/admin/produtos", off("solar:/admin/produtos"))).toBeNull();
  });

  it("subpágina com item próprio segue o próprio item", () => {
    // Orçamentos desligado não fecha "Perguntas do formulário"
    expect(offPathFor("/admin/solar/perguntas", off("solar:/admin/solar"))).toBeNull();
    expect(offPathFor("/admin/solar/abc-123", off("solar:/admin/solar"))?.label).toBe("Orçamentos");
  });

  it("itens fixos nunca desligam (nem pelo endereço)", () => {
    const fixos = ADMIN_NAV.filter((i) => i.fixed).map((i) => i.href);
    expect(fixos).toEqual(expect.arrayContaining(["/admin", "/admin/notificacoes", "/admin/config", "/admin/equipe", "/admin/seguranca"]));
    expect(TOGGLABLE_NAV.some((i) => i.fixed)).toBe(false);
    expect(offPathFor("/admin/config", off("geral:/admin/config"))).toBeNull();
    expect(offPathFor("/admin/config/pagamentos", off("geral:/admin/config"))).toBeNull();
    expect(offPathFor("/admin/pessoa/xyz", off(...TOGGLABLE_NAV.map(menuKey)))).toBeNull();
  });
});
