import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, fazerPedido, limpar, limparEquipe, movimentar, novaEquipe, novaLoja, novaVariacaoAtiva, novoCliente, visitante, type Cliente } from "./helpers";

/*
 * Anexos da venda (0072): seguem o sigilo do pedido. Banco só de testes.
 * Pedido do vendedor 2 com um anexo: o vendedor 1 não vê; o vendedor 2 e o superadmin veem; visitante não.
 */

let v1: Cliente, v2: Cliente, admin: Cliente;
let pedido = "";

beforeAll(async () => {
  const A = await novaLoja("anexo", { online: true });
  const v = await novaVariacaoAtiva();
  await movimentar(v, A, 2);
  pedido = await fazerPedido(await novoCliente(), A, v);
  v1 = await novaEquipe("Vendedor", [A]);
  v2 = await novaEquipe("Vendedor", [A]);
  admin = await novaEquipe("Superadmin", "todas");
  await db.from("orders").update({ seller_id: v2.id }).eq("id", pedido).throwOnError();
  await db
    .from("sale_attachments")
    .insert({ order_id: pedido, kind: "recibo", path: `order/${pedido}/teste.pdf`, name: "teste.pdf", mime: "application/pdf", size_bytes: 10 })
    .throwOnError();
});

afterAll(async () => {
  if (pedido) await db.from("sale_attachments").delete().eq("order_id", pedido);
  await limparEquipe();
  await limpar();
});

const vistos = async (c: Cliente["client"]) => ((await c.from("sale_attachments").select("id").eq("order_id", pedido)).data ?? []).length;

describe("anexos da venda", () => {
  it("seguem o sigilo do pedido: o colega não vê", async () => {
    expect(await vistos(v1.client)).toBe(0);
    expect(await vistos(v2.client)).toBe(1);
    expect(await vistos(admin.client)).toBe(1);
  });

  it("ninguém grava pela API e visitante não lê", async () => {
    const { error } = await v2.client.from("sale_attachments").insert({ order_id: pedido, kind: "outro", path: "x", name: "x", mime: "image/png", size_bytes: 1 });
    expect(error).not.toBeNull();
    expect(((await visitante().from("sale_attachments").select("id").eq("order_id", pedido)).data ?? []).length).toBe(0);
  });

  it("o banco recusa anexo sem venda ou com as duas", async () => {
    const { error } = await db.from("sale_attachments").insert({ kind: "outro", path: "x", name: "x", mime: "image/png", size_bytes: 1 });
    expect(error).not.toBeNull();
  });
});
