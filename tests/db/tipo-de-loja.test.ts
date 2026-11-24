import { afterAll, describe, expect, it } from "vitest";
import { db, limpar, lojaPrincipal, novaLoja } from "./helpers";

// Tipo de loja (0061). Banco só de testes.
afterAll(limpar);

const segmento = async (id: string) => (await db.from("stores").select("segment").eq("id", id).single()).data?.segment;

describe("tipo de loja", () => {
  it("loja nova atende as duas áreas", async () => {
    expect(await segmento(await novaLoja("seg-padrao"))).toBe("ambos");
  });

  it("aceita só solar e só mobilidade", async () => {
    const a = await novaLoja("seg-solar");
    const b = await novaLoja("seg-mob");
    expect((await db.from("stores").update({ segment: "solar" }).eq("id", a)).error).toBeNull();
    expect((await db.from("stores").update({ segment: "mobilidade" }).eq("id", b)).error).toBeNull();
    expect(await segmento(a)).toBe("solar");
    expect(await segmento(b)).toBe("mobilidade");
  });

  it("recusa valor fora da lista", async () => {
    const id = await novaLoja("seg-x");
    expect((await db.from("stores").update({ segment: "motos" }).eq("id", id)).error).not.toBeNull();
  });

  it("a loja principal atende sempre as duas", async () => {
    const p = await lojaPrincipal();
    expect((await db.from("stores").update({ segment: "solar" }).eq("id", p)).error).not.toBeNull();
    expect(await segmento(p)).toBe("ambos");
  });
});
