import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, limpar, movimentar, novaLoja, novaVariacao, novoCliente, visitante } from "./helpers";

// Custo médio ponderado por loja (0059). Banco só de testes.

let A: string;
let B: string;

beforeAll(async () => {
  A = await novaLoja("custo-a");
  B = await novaLoja("custo-b");
});
afterAll(limpar);

const entrada = async (v: string, loja: string, qtd: number, custo: number | null) => {
  const { error } = await db.from("inventory_movements").insert({ variant_id: v, store_id: loja, quantity: qtd, reason: "entry", unit_cost_cents: custo });
  expect(error).toBeNull();
};
const medio = async (v: string, loja: string) =>
  (await db.from("store_stock_cost").select("avg_cost_cents").eq("variant_id", v).eq("store_id", loja).maybeSingle()).data?.avg_cost_cents ?? null;

describe("custo médio por loja", () => {
  it("primeira entrada define o custo; a segunda faz a média ponderada", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 10, 10000);
    expect(await medio(v, A)).toBe(10000);
    await entrada(v, A, 10, 13000);
    expect(await medio(v, A)).toBe(11500);
  });

  it("entrada sem custo não muda o custo médio", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 4, 20000);
    await entrada(v, A, 6, null);
    expect(await medio(v, A)).toBe(20000);
  });

  it("saída grava o custo médio do momento e não muda o médio", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 10, 10000);
    await entrada(v, A, 10, 13000);
    expect(await movimentar(v, A, -3, "adjustment")).toBeNull();
    const { data } = await db.from("inventory_movements").select("unit_cost_cents").eq("variant_id", v).lt("quantity", 0).single();
    expect(data?.unit_cost_cents).toBe(11500);
    expect(await medio(v, A)).toBe(11500);
  });

  it("transferência leva o custo da origem para o destino", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 10, 11500);
    const { error } = await db.rpc("transfer_stock", {
      p_actor: null as unknown as string, p_variant: v, p_from: A, p_to: B, p_qty: 4, p_note: "teste automático",
    });
    expect(error).toBeNull();
    expect(await medio(v, B)).toBe(11500);
    await entrada(v, B, 4, 20000); // 4 × 115 + 4 × 200 = 157,50
    expect(await medio(v, B)).toBe(15750);
    expect(await medio(v, A)).toBe(11500);
  });

  it("estoque antigo sem custo assume o custo da primeira entrada com custo", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 5, null);
    await entrada(v, A, 5, 8000);
    expect(await medio(v, A)).toBe(8000);
  });
});

describe("custo é privado", () => {
  it("visitante e cliente não leem o custo", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 3, 5000);
    const { data: anon } = await visitante().from("store_stock_cost").select("avg_cost_cents").eq("variant_id", v);
    expect(anon ?? []).toEqual([]);
    const c = await novoCliente({ completo: false });
    const { data: cli } = await c.client.from("store_stock_cost").select("avg_cost_cents").eq("variant_id", v);
    expect(cli ?? []).toEqual([]);
  });
});
