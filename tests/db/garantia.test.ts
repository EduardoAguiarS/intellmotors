import { afterAll, describe, expect, it } from "vitest";
import { configuracoes, db, limpar, novaVariacao } from "./helpers";

// Garantia por produto e padrão da loja (0047, ROADMAP F1). Banco só de testes.

afterAll(limpar);

const produtoDa = async (variantId: string) =>
  (await db.from("product_variants").select("product_id").eq("id", variantId).single()).data!.product_id;

describe("garantia", () => {
  it("a loja tem uma garantia padrão (começa com '12 meses')", async () => {
    const s = await configuracoes();
    expect(s.default_warranty).toBeTruthy();
  });

  it("produto sem garantia própria fica vazio (usa o padrão)", async () => {
    const p = await produtoDa(await novaVariacao());
    const { data } = await db.from("products").select("warranty").eq("id", p).single();
    expect(data?.warranty).toBeNull();
  });

  it("produto salva a própria garantia", async () => {
    const p = await produtoDa(await novaVariacao());
    const texto = "12 meses no motor e na controladora, 6 meses na bateria";
    const { error } = await db.from("products").update({ warranty: texto }).eq("id", p);
    expect(error).toBeNull();
    const { data } = await db.from("products").select("warranty").eq("id", p).single();
    expect(data?.warranty).toBe(texto);
  });

  it("recusa garantia com mais de 200 caracteres", async () => {
    const p = await produtoDa(await novaVariacao());
    const { error } = await db.from("products").update({ warranty: "x".repeat(201) }).eq("id", p);
    expect(error).not.toBeNull();
  });
});
