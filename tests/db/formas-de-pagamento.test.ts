import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { carrinho, db, limpar, movimentar, novaLoja, novaVariacaoAtiva, novoCliente, type Cliente } from "./helpers";

/*
 * Formas de pagamento do site (0080). Banco só de testes.
 * Pix e cartão online desligados em Configurações → Pagamentos: o pedido do site com eles é recusado no banco
 * (mesmo chamando create_order direto), e "combinar com o vendedor" continua valendo.
 */

let cli: Cliente, loja: string, variante: string;

const ligar = (pix: boolean, card: boolean) =>
  db.from("store_settings").update({ online_pix_enabled: pix, online_card_enabled: card }).eq("id", 1).throwOnError();

const pedir = (payment: "mercadopago_pix" | "mercadopago_card" | "seller_direct") =>
  cli.client.rpc("create_order", { p_delivery: "pickup", p_payment: payment });

beforeAll(async () => {
  loja = await novaLoja("pagamento", { online: true, pickup: true });
  variante = await novaVariacaoAtiva();
  await movimentar(variante, loja, 10);
  cli = await novoCliente();
});

afterAll(async () => {
  await ligar(true, true);
  await limpar();
});

describe("formas de pagamento", () => {
  it("diz o que está ligado (seller_direct sempre)", async () => {
    await ligar(false, true);
    const on = async (p: "mercadopago_pix" | "mercadopago_card" | "seller_direct") =>
      (await db.rpc("payment_method_enabled", { p })).data;
    expect(await on("mercadopago_pix")).toBe(false);
    expect(await on("mercadopago_card")).toBe(true);
    expect(await on("seller_direct")).toBe(true);
  });

  it("recusa pedido do site com Pix desligado e não reserva nada", async () => {
    await ligar(false, false);
    await carrinho(cli.id, loja, [[variante, 1]]);
    const { error } = await pedir("mercadopago_pix");
    expect(error?.message).toContain("payment_unavailable");
    expect((await pedir("mercadopago_card")).error?.message).toContain("payment_unavailable");
    const { data } = await db.from("store_stock").select("reserved").eq("store_id", loja).eq("variant_id", variante).single();
    expect(data?.reserved).toBe(0);
  });

  it("combinar com o vendedor continua funcionando com tudo desligado", async () => {
    const { data, error } = await pedir("seller_direct");
    expect(error).toBeNull();
    expect((data as { payment_method: string }).payment_method).toBe("seller_direct");
  });

  it("religado, o Pix volta a criar pedido", async () => {
    await ligar(true, false);
    await carrinho(cli.id, loja, [[variante, 1]]);
    const { error } = await pedir("mercadopago_pix");
    expect(error).toBeNull();
  });

  it("só o gateway aceito pelo banco pode ser gravado", async () => {
    const { error } = await db.from("store_settings").update({ payment_gateway: "outro" }).eq("id", 1);
    expect(error).not.toBeNull();
  });
});
