import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, limpar, movimentar, novaLoja, novaVariacao, novoCliente, type Cliente } from "./helpers";

/*
 * Avise-me quando o PRODUTO inteiro é reativado (0081). Banco só de testes.
 * Antes, só a volta do estoque ou a reativação da variação avisavam.
 */

let cli: Cliente, loja: string, lojaVazia: string, variante: string, produto: string;

const avisos = async () =>
  ((await db.from("notifications").select("title, link").eq("user_id", cli.id).eq("kind", "stock")).data ?? []) as { title: string; link: string }[];
const pedido = async (store: string) =>
  (await db.from("stock_alerts").select("notified_at").eq("variant_id", variante).eq("store_id", store).single()).data?.notified_at ?? null;
const ativar = (active: boolean) => db.from("products").update({ active }).eq("id", produto).throwOnError();

beforeAll(async () => {
  loja = await novaLoja("aviseme", { online: true });
  lojaVazia = await novaLoja("aviseme-vazia", { online: true });
  variante = await novaVariacao(); // produto inativo
  produto = ((await db.from("product_variants").select("product_id").eq("id", variante).single()).data as { product_id: string }).product_id;
  cli = await novoCliente();
  // estoque entra com o produto inativo: ninguém é avisado ainda
  await db.from("stock_alerts").insert([
    { user_id: cli.id, email: cli.email, variant_id: variante, store_id: loja },
    { user_id: cli.id, email: cli.email, variant_id: variante, store_id: lojaVazia },
  ]).throwOnError();
  expect(await movimentar(variante, loja, 3)).toBeNull();
});

afterAll(async () => {
  await limpar();
});

describe("avise-me com o produto reativado", () => {
  it("estoque com o produto fora do site não avisa", async () => {
    expect(await avisos()).toEqual([]);
    expect(await pedido(loja)).toBeNull();
  });

  it("reativar o produto avisa quem espera na loja com saldo (e só nela)", async () => {
    await ativar(true);
    const a = await avisos();
    expect(a).toHaveLength(1);
    expect(a[0].title).toBe("Voltou ao estoque!");
    expect(a[0].link).toContain(`?v=${variante}`);
    expect(await pedido(loja)).not.toBeNull();
    expect(await pedido(lojaVazia)).toBeNull(); // sem saldo: continua esperando
  });

  it("desativar e reativar de novo não repete o aviso", async () => {
    await ativar(false);
    await ativar(true);
    expect(await avisos()).toHaveLength(1);
  });

  it("variação desativada não avisa quando o produto volta", async () => {
    const outra = await novaVariacao();
    const p2 = ((await db.from("product_variants").select("product_id").eq("id", outra).single()).data as { product_id: string }).product_id;
    await db.from("product_variants").update({ active: false }).eq("id", outra).throwOnError();
    await db.from("stock_alerts").insert({ user_id: cli.id, email: cli.email, variant_id: outra, store_id: loja }).throwOnError();
    expect(await movimentar(outra, loja, 2)).toBeNull();
    await db.from("products").update({ active: true }).eq("id", p2).throwOnError();
    expect(await avisos()).toHaveLength(1);
  });
});
