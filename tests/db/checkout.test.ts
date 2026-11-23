import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  carrinho,
  configuracoes,
  cotar,
  db,
  limpar,
  lojaPrincipal,
  movimentar,
  novaArea,
  novaLoja,
  novaVariacaoAtiva,
  novoCliente,
  novoCupom,
  saldo,
  type Cliente,
} from "./helpers";

/*
 * Checkout e entrega (checkout_calc/checkout_quote e create_order, 0043). Banco só de testes.
 * Lojas: S (vende pelo site, com retirada), T (vende pelo site), U (vende pelo site, SEM retirada), O (fora do site).
 * Áreas: S atende 99990000–99990999 (frete R$ 25, grátis acima de R$ 300); T atende 99991000–99991999 (frete R$ 40).
 * Produto de R$ 100,00 com 5 unidades em S e 5 em U.
 */

const CEP_S = "99990100";
const CEP_T = "99991100";

let S: string, T: string, U: string, O: string, principal: string;
let v: string;
let pixPct: number;
let cli: Cliente;

beforeAll(async () => {
  const s = await configuracoes();
  pixPct = s.pix_discount_pct;
  S = await novaLoja("s", { online: true });
  T = await novaLoja("t", { online: true });
  U = await novaLoja("u", { online: true, pickup: false });
  O = await novaLoja("o", { online: false });
  principal = await lojaPrincipal();
  await novaArea(S, "99990000", "99990999", 2500, 30000);
  await novaArea(T, "99991000", "99991999", 4000);
  v = await novaVariacaoAtiva();
  await movimentar(v, S, 5);
  await movimentar(v, U, 5);
  cli = await novoCliente();
});
afterAll(limpar);

describe("cálculo do checkout: entrega e retirada", () => {
  it("entrega dentro da área da loja: frete da área e quanto falta para o grátis", async () => {
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_S });
    expect(q.errors).toEqual([]);
    expect(q.store_id).toBe(S);
    expect(q.cep_status).toBe("served");
    expect(q.subtotal).toBe(10000);
    expect(q.fee).toBe(2500);
    expect(q.free_missing).toBe(20000);
    expect(q.total).toBe(12500);
  });

  it("frete grátis quando o pedido passa do valor da área", async () => {
    await carrinho(cli.id, S, [[v, 3]]);
    const q = await cotar(cli, { cep: CEP_S });
    expect(q.errors).toEqual([]);
    expect(q.subtotal).toBe(30000);
    expect(q.fee).toBe(0);
    expect(q.fee_reason).toBe("free_threshold");
    expect(q.total).toBe(30000);
  });

  it("Pix: desconto pelo percentual das configurações", async () => {
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_S, pagamento: "mercadopago_pix" });
    const pix = Math.round((10000 * pixPct) / 100);
    expect(q.pix_discount).toBe(pix);
    expect(q.total).toBe(10000 - pix + 2500);
  });

  it("CEP inválido", async () => {
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: "123" });
    expect(q.errors).toContain("cep_invalid");
  });

  it("CEP fora da loja, mas atendido por outra: oferece a outra loja", async () => {
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_T });
    expect(q.errors).toContain("cep_not_served");
    expect(q.other_store_id).toBe(T);
    expect(q.other_store_fee).toBe(4000);
  });

  it("retirada na loja que aceita: sem frete", async () => {
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { delivery: "pickup" });
    expect(q.errors).toEqual([]);
    expect(q.fee).toBe(0);
    expect(q.total).toBe(10000);
  });

  it("retirada recusada na loja que não faz retirada", async () => {
    await carrinho(cli.id, U, [[v, 1]]);
    const q = await cotar(cli, { delivery: "pickup" });
    expect(q.errors).toContain("pickup_unavailable");
  });
});

describe("cálculo do checkout: loja e estoque", () => {
  it("o estoque conferido é o da loja do carrinho (T não tem o produto)", async () => {
    await carrinho(cli.id, T, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_T });
    expect(q.store_id).toBe(T);
    expect(q.errors).toContain(`insufficient_stock:${v}`);
  });

  it("carrinho numa loja fora do site usa a loja principal", async () => {
    await carrinho(cli.id, O, [[v, 1]]);
    const q = await cotar(cli, { delivery: "pickup" });
    expect(q.store_id).toBe(principal);
  });

  it("pedir mais que o disponível na loja", async () => {
    await carrinho(cli.id, S, [[v, 6]]);
    const q = await cotar(cli, { cep: CEP_S });
    expect(q.errors).toContain(`insufficient_stock:${v}`);
  });
});

describe("cupons", () => {
  it("percentual sobre o pedido", async () => {
    const c = await novoCupom("dez", { kind: "percent", value: 10, scope: "all" });
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_S, cupom: c.code });
    expect(q.errors).toEqual([]);
    expect(q.discount).toBe(1000);
    expect(q.total).toBe(10000 - 1000 + 2500);
  });

  it("valor fixo", async () => {
    const c = await novoCupom("fixo", { kind: "fixed", value: 3000, scope: "all" });
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_S, cupom: c.code });
    expect(q.discount).toBe(3000);
  });

  it("valor mínimo não atingido", async () => {
    const c = await novoCupom("min", { kind: "percent", value: 10, scope: "all", min_subtotal_cents: 50000 });
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_S, cupom: c.code });
    expect(q.errors).toContain("coupon_min_subtotal");
    expect(q.discount).toBe(0);
  });

  it("cupom vencido", async () => {
    const c = await novoCupom("vencido", { kind: "percent", value: 10, scope: "all", ends_at: "2020-01-01T00:00:00Z" });
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_S, cupom: c.code });
    expect(q.errors).toContain("coupon_invalid");
  });

  it("cupom só de outra loja", async () => {
    const c = await novoCupom("so-t", { kind: "percent", value: 10, scope: "all" });
    const { error } = await db.from("coupon_stores").insert({ coupon_id: c.id, store_id: T });
    expect(error).toBeNull();
    await carrinho(cli.id, S, [[v, 1]]);
    const q = await cotar(cli, { cep: CEP_S, cupom: c.code });
    expect(q.errors).toContain("coupon_store");
  });
});

describe("criar o pedido (create_order)", () => {
  it("cria na loja do carrinho, com o total da cotação, reserva o estoque e esvazia o carrinho", async () => {
    const cartId = await carrinho(cli.id, S, [[v, 2]]);
    const q = await cotar(cli, { cep: CEP_S, pagamento: "mercadopago_pix" });
    expect(q.errors).toEqual([]);

    const { data: pedido, error } = await cli.client.rpc("create_order", { p_delivery: "delivery", p_payment: "mercadopago_pix" });
    expect(error).toBeNull();
    expect(pedido?.status).toBe("awaiting_payment");
    expect(pedido?.store_id).toBe(S);
    expect(pedido?.total_cents).toBe(q.total);

    expect(await saldo(v, S)).toEqual({ stock: 5, reserved: 2 });

    const { count } = await db.from("cart_items").select("*", { count: "exact", head: true }).eq("cart_id", cartId);
    expect(count).toBe(0);

    const { data: pag } = await db.from("payments").select("amount_cents").eq("order_id", pedido!.id).single();
    expect(pag?.amount_cents).toBe(q.total);
  });

  it("sem estoque suficiente, o pedido inteiro é desfeito", async () => {
    await carrinho(cli.id, S, [[v, 4]]); // sobraram 3 disponíveis
    const { error } = await cli.client.rpc("create_order", { p_delivery: "delivery", p_payment: "mercadopago_pix" });
    expect(error?.message).toContain("insufficient_stock");
    expect(await saldo(v, S)).toEqual({ stock: 5, reserved: 2 });
    const { count } = await db.from("orders").select("*", { count: "exact", head: true }).eq("user_id", cli.id);
    expect(count).toBe(1);
  });

  it("cadastro incompleto não finaliza", async () => {
    const incompleto = await novoCliente({ completo: false });
    await carrinho(incompleto.id, S, [[v, 1]]);
    const { error } = await incompleto.client.rpc("create_order", { p_delivery: "pickup", p_payment: "mercadopago_pix" });
    expect(error?.message).toContain("profile_incomplete");
  });
});
