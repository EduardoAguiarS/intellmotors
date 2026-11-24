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

describe("informar custo (set_stock_cost, 0060)", () => {
  const informar = (v: string, loja: string, custo: number) =>
    db.rpc("set_stock_cost", { p_actor: null as unknown as string, p_store: loja, p_variant: v, p_cost: custo });

  it("define o custo sem mexer no saldo e registra no histórico", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 5, null);
    expect((await informar(v, A, 9000)).error).toBeNull();
    expect(await medio(v, A)).toBe(9000);
    const { data: s } = await db.from("store_stock").select("stock").eq("variant_id", v).eq("store_id", A).single();
    expect(s?.stock).toBe(5);
    const { data: m } = await db.from("inventory_movements").select("quantity, unit_cost_cents, note").eq("variant_id", v).eq("quantity", 0).single();
    expect(m).toMatchObject({ quantity: 0, unit_cost_cents: 9000, note: "Custo informado" });
    await entrada(v, A, 5, 11000); // 5 × 90 + 5 × 110 = média 100
    expect(await medio(v, A)).toBe(10000);
  });

  it("custo igual não grava de novo; negativo é recusado", async () => {
    const v = await novaVariacao();
    await entrada(v, A, 2, 5000);
    await informar(v, A, 5000);
    const { count } = await db.from("inventory_movements").select("id", { count: "exact", head: true }).eq("variant_id", v).eq("quantity", 0);
    expect(count).toBe(0);
    expect((await informar(v, A, -1)).error?.message).toContain("invalid_cost");
  });
});
