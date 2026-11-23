import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, fazerPedido, limpar, movimentar, novaLoja, novaVariacaoAtiva, novoCliente, saldo, type Cliente } from "./helpers";

/*
 * Pagamento e expiração (mark_order_paid e release_order_stock da 0031; expire_stale_orders). Banco só de testes.
 * O Mercado Pago não é chamado: o webhook (Edge Function) chama mark_order_paid quando o pagamento é aprovado,
 * e é essa função do banco que o teste chama direto.
 * Loja S (vende pelo site, com retirada) e produto com 5 unidades em S.
 */

let S: string, v: string;
let cli: Cliente;
let pago: string, vencido: string, noPrazo: string;

const status = async (id: string) => (await db.from("orders").select("status").eq("id", id).single()).data?.status;
const vendas = async (orderId: string) =>
  (await db.from("inventory_movements").select("quantity").eq("order_id", orderId).eq("reason", "sale")).data ?? [];
const pagar = (id: string) => db.rpc("mark_order_paid", { p_order: id });

beforeAll(async () => {
  S = await novaLoja("s", { online: true });
  v = await novaVariacaoAtiva();
  await movimentar(v, S, 5);
  cli = await novoCliente();
});
afterAll(limpar);

describe("pedido pago", () => {
  it("vira 'pago' e a reserva vira venda: físico baixa, reservado zera, uma movimentação de venda", async () => {
    pago = await fazerPedido(cli, S, v, 2);
    expect(await saldo(v, S)).toEqual({ stock: 5, reserved: 2 });

    const { error } = await pagar(pago);
    expect(error).toBeNull();
    expect(await status(pago)).toBe("paid");
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 0 });
    expect(await vendas(pago)).toEqual([{ quantity: -2 }]);
  });

  it("aviso repetido do Mercado Pago não baixa o estoque de novo", async () => {
    const { error } = await pagar(pago);
    expect(error).toBeNull();
    expect(await status(pago)).toBe("paid");
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 0 });
    expect(await vendas(pago)).toHaveLength(1);
  });
});

describe("expiração da reserva", () => {
  it("pedido não pago no prazo expira e devolve a reserva (o físico não muda)", async () => {
    vencido = await fazerPedido(cli, S, v, 1);
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 1 });
    await db.from("orders").update({ reserved_until: new Date(Date.now() - 60_000).toISOString() }).eq("id", vencido);

    const { error } = await db.rpc("expire_stale_orders");
    expect(error).toBeNull();
    expect(await status(vencido)).toBe("expired");
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 0 });
  });

  it("a rotina não mexe em pedido pago nem em pedido ainda no prazo", async () => {
    noPrazo = await fazerPedido(cli, S, v, 1);
    const { error } = await db.rpc("expire_stale_orders");
    expect(error).toBeNull();
    expect(await status(pago)).toBe("paid");
    expect(await status(noPrazo)).toBe("awaiting_payment");
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 1 });
  });

  it("cancelar devolve a reserva", async () => {
    const { error } = await db.rpc("release_order_stock", { p_order: noPrazo, p_status: "cancelled" });
    expect(error).toBeNull();
    expect(await status(noPrazo)).toBe("cancelled");
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 0 });
  });

  it("pagamento que chega depois de expirar não ressuscita o pedido nem baixa estoque", async () => {
    const { error } = await pagar(vencido);
    expect(error).toBeNull();
    expect(await status(vencido)).toBe("expired");
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 0 });
    expect(await vendas(vencido)).toEqual([]);
  });

  it("cancelar pedido já pago não devolve nada", async () => {
    const { error } = await db.rpc("release_order_stock", { p_order: pago, p_status: "cancelled" });
    expect(error).toBeNull();
    expect(await status(pago)).toBe("paid");
    expect(await saldo(v, S)).toEqual({ stock: 3, reserved: 0 });
  });
});
