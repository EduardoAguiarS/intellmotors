import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, limpar, lojaPrincipal, movimentar, novaVariacao } from "./helpers";

/*
 * Preço a definir (0078). Banco só de testes.
 * Produto sem preço pode ser cadastrado, mas não fica à venda no site enquanto alguma variação ativa estiver sem preço.
 * "Só orçamento" e variação desativada continuam livres.
 */

let variante: string, produto: string;

const ativar = (active: boolean) => db.from("products").update({ active }).eq("id", produto);
const preco = (price_cents: number) => db.from("product_variants").update({ price_cents }).eq("id", variante);

beforeAll(async () => {
  variante = await novaVariacao(); // produto inativo, R$ 100,00
  const { data } = await db.from("product_variants").select("product_id").eq("id", variante).single().throwOnError();
  produto = (data as { product_id: string }).product_id;
});

afterAll(async () => {
  await limpar();
});

describe("preço a definir", () => {
  it("produto fora do site aceita preço zero (a definir)", async () => {
    expect((await preco(0)).error).toBeNull();
  });

  it("não deixa pôr no site com variação ativa sem preço", async () => {
    const { error } = await ativar(true);
    expect(error?.message).toContain("price_required");
  });

  it("com preço, ativa; depois não deixa zerar o preço com o produto à venda", async () => {
    expect((await preco(15000)).error).toBeNull();
    expect((await ativar(true)).error).toBeNull();
    expect((await preco(0)).error?.message).toContain("price_required");
  });

  it("variação desativada pode ficar sem preço no produto à venda", async () => {
    expect((await db.from("product_variants").update({ active: false, price_cents: 0 }).eq("id", variante)).error).toBeNull();
    // volta: reativar a variação sem preço é recusado
    expect((await db.from("product_variants").update({ active: true }).eq("id", variante)).error?.message).toContain("price_required");
  });

  it("só orçamento (kits) fica no site mesmo sem preço", async () => {
    await ativar(false).throwOnError();
    await db.from("product_variants").update({ active: true }).eq("id", variante).throwOnError();
    const { error } = await db.from("products").update({ quote_only: true, active: true }).eq("id", produto);
    expect(error).toBeNull();
  });
});

describe("pendências: estoque nunca lançado (0079)", () => {
  it("variação sem movimentação aparece; depois da entrada, some; custo informado (quantidade 0) não conta", async () => {
    const nova = await novaVariacao();
    const loja = await lojaPrincipal();
    const nunca = async () => ((await db.rpc("variants_never_stocked", { p_variants: [nova], p_stores: [loja] })).data ?? []) as string[];
    expect(await nunca()).toEqual([nova]);
    expect((await db.rpc("set_stock_cost", { p_actor: null as unknown as string, p_store: loja, p_variant: nova, p_cost: 500 })).error).toBeNull();
    expect(await nunca()).toEqual([nova]);
    expect(await movimentar(nova, loja, 2)).toBeNull();
    expect(await nunca()).toEqual([]);
  });
});
