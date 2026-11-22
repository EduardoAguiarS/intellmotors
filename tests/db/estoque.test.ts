import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, limpar, movimentar, novaLoja, novaVariacao, saldo } from "./helpers";

// Estoque por loja e transferência (0031, 0039, 0045). Banco só de testes.

let A: string;
let B: string;
let inativa: string;

beforeAll(async () => {
  A = await novaLoja("a");
  B = await novaLoja("b");
  inativa = await novaLoja("inativa", { active: false });
});
afterAll(limpar);

/** transfer_stock como o painel chama (sem pessoa: actor vazio nos testes). */
const transferir = (variant: string, de: string, para: string, qtd: number) =>
  db.rpc("transfer_stock", {
    p_actor: null as unknown as string, // o banco aceita sem autor; o painel sempre manda quem fez
    p_variant: variant,
    p_from: de,
    p_to: para,
    p_qty: qtd,
    p_note: "teste automático",
  });

describe("estoque por loja", () => {
  it("entrada sobe o saldo só na loja da entrada", async () => {
    const v = await novaVariacao();
    expect(await movimentar(v, A, 10)).toBeNull();
    expect((await saldo(v, A)).stock).toBe(10);
    expect((await saldo(v, B)).stock).toBe(0);
  });

  it("ajuste negativo dentro do saldo", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 10);
    expect(await movimentar(v, A, -3, "adjustment")).toBeNull();
    expect((await saldo(v, A)).stock).toBe(7);
  });

  it("saída maior que o saldo é recusada e nada muda", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 5);
    expect(await movimentar(v, A, -6, "adjustment")).not.toBeNull();
    expect((await saldo(v, A)).stock).toBe(5);
  });
});

describe("transferência entre lojas (transfer_stock)", () => {
  it("move de A para B, o total não muda e as duas pontas ficam ligadas", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 10);

    const { data: transferId, error } = await transferir(v, A, B, 4);
    expect(error).toBeNull();
    expect(transferId).toBeTruthy();

    const [a, b] = [await saldo(v, A), await saldo(v, B)];
    expect(a.stock).toBe(6);
    expect(b.stock).toBe(4);
    expect(a.stock + b.stock).toBe(10);

    const { data: movs } = await db
      .from("inventory_movements")
      .select("quantity, store_id, transfer_id")
      .eq("variant_id", v)
      .eq("reason", "transfer")
      .order("quantity");
    expect(movs).toHaveLength(2);
    expect(movs?.[0]).toMatchObject({ quantity: -4, store_id: A, transfer_id: transferId });
    expect(movs?.[1]).toMatchObject({ quantity: 4, store_id: B, transfer_id: transferId });
  });

  it("recusa mais que o disponível: o que está reservado para pedidos não sai", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 10);
    await db.from("store_stock").update({ reserved: 3 }).eq("variant_id", v).eq("store_id", A); // 7 disponíveis

    const { error } = await transferir(v, A, B, 8);
    expect(error?.message).toContain("insufficient_stock");
    expect(await saldo(v, A)).toEqual({ stock: 10, reserved: 3 });
    expect((await saldo(v, B)).stock).toBe(0);
  });

  it("aceita exatamente o disponível", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 10);
    await db.from("store_stock").update({ reserved: 3 }).eq("variant_id", v).eq("store_id", A);

    const { error } = await transferir(v, A, B, 7);
    expect(error).toBeNull();
    expect(await saldo(v, A)).toEqual({ stock: 3, reserved: 3 });
    expect((await saldo(v, B)).stock).toBe(7);
  });

  it("recusa origem igual ao destino", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 10);
    const { error } = await transferir(v, A, A, 1);
    expect(error?.message).toContain("same_store");
    expect((await saldo(v, A)).stock).toBe(10);
  });

  it("recusa loja de destino desativada", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 10);
    const { error } = await transferir(v, A, inativa, 1);
    expect(error?.message).toContain("inactive_store");
    expect((await saldo(v, A)).stock).toBe(10);
  });

  it("recusa quantidade zero", async () => {
    const v = await novaVariacao();
    await movimentar(v, A, 10);
    const { error } = await transferir(v, A, B, 0);
    expect(error?.message).toContain("invalid_quantity");
  });
});
