import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  db,
  fazerPedido,
  limpar,
  limparEquipe,
  movimentar,
  novaEquipe,
  novaLoja,
  novaVariacaoAtiva,
  novoCliente,
  saldo,
  visitante,
  type Cliente,
} from "./helpers";

/*
 * Permissões (RLS: 0006, 0030 can_store, 0036, 0037). Banco só de testes.
 * Cada pessoa ENTRA com a própria conta e o teste confere o que ela vê e o que consegue fazer.
 * Lojas A e B (vendem pelo site, com retirada). Cliente 1 compra na A; cliente 2 compra na B.
 */

let A: string, B: string, v: string;
let c1: Cliente, c2: Cliente, vendedorB: Cliente, estoqueA: Cliente, admin: Cliente;
let pedidoA: string, pedidoB: string;

beforeAll(async () => {
  A = await novaLoja("a", { online: true });
  B = await novaLoja("b", { online: true });
  v = await novaVariacaoAtiva();
  await movimentar(v, A, 5);
  await movimentar(v, B, 5);
  c1 = await novoCliente();
  c2 = await novoCliente();
  pedidoA = await fazerPedido(c1, A, v);
  pedidoB = await fazerPedido(c2, B, v);
  vendedorB = await novaEquipe("Vendedor", [B]);
  estoqueA = await novaEquipe("Estoque", [A]);
  admin = await novaEquipe("Superadmin", "todas");
});
afterAll(async () => {
  await limparEquipe();
  await limpar();
});

const pedidosVistos = async (c: Cliente["client"]) =>
  ((await c.from("orders").select("id").in("id", [pedidoA, pedidoB])).data ?? []).map((o) => o.id).sort();
const perfisVistos = async (c: Cliente["client"]) =>
  ((await c.from("profiles").select("id").in("id", [c1.id, c2.id])).data ?? []).map((p) => p.id).sort();
const lojasDasMovimentacoes = async (c: Cliente["client"]) =>
  [...new Set(((await c.from("inventory_movements").select("store_id").in("store_id", [A, B])).data ?? []).map((m) => m.store_id))].sort();

describe("visitante (sem login)", () => {
  const anon = visitante();

  it("vê produtos ativos", async () => {
    const { data } = await anon.from("product_variants").select("id").eq("id", v);
    expect(data).toHaveLength(1);
  });

  it("não lê pedidos, cadastros de clientes nem estoque", async () => {
    expect(await pedidosVistos(anon)).toEqual([]);
    expect(await perfisVistos(anon)).toEqual([]);
    expect(await lojasDasMovimentacoes(anon)).toEqual([]);
  });
});

describe("cliente", () => {
  it("vê só o próprio pedido", async () => {
    expect(await pedidosVistos(c1.client)).toEqual([pedidoA]);
    expect(await pedidosVistos(c2.client)).toEqual([pedidoB]);
  });

  it("vê só o próprio cadastro", async () => {
    expect(await perfisVistos(c1.client)).toEqual([c1.id]);
  });

  it("não lê o estoque", async () => {
    expect(await lojasDasMovimentacoes(c1.client)).toEqual([]);
  });

  it("não consegue mudar o status do próprio pedido", async () => {
    const { data } = await c1.client.from("orders").update({ status: "paid" }).eq("id", pedidoA).select("id");
    expect(data ?? []).toEqual([]);
    const { data: real } = await db.from("orders").select("status").eq("id", pedidoA).single();
    expect(real?.status).toBe("awaiting_payment");
  });
});

describe("vendedor só da loja B", () => {
  it("vê os pedidos da B e não os da A", async () => {
    expect(await pedidosVistos(vendedorB.client)).toEqual([pedidoB]);
  });

  it("vê os cadastros dos clientes (permissão de clientes)", async () => {
    expect(await perfisVistos(vendedorB.client)).toEqual([c1.id, c2.id].sort());
  });

  it("não lê nem lança estoque (sem permissão de estoque)", async () => {
    expect(await lojasDasMovimentacoes(vendedorB.client)).toEqual([]);
    const { error } = await vendedorB.client
      .from("inventory_movements")
      .insert({ variant_id: v, store_id: B, quantity: 1, reason: "entry", note: "teste" });
    expect(error).not.toBeNull();
  });
});

describe("estoque só da loja A", () => {
  it("lê as movimentações da A e não as da B", async () => {
    expect(await lojasDasMovimentacoes(estoqueA.client)).toEqual([A]);
  });

  it("lança entrada na A", async () => {
    const antes = (await saldo(v, A)).stock;
    const { error } = await estoqueA.client
      .from("inventory_movements")
      .insert({ variant_id: v, store_id: A, quantity: 1, reason: "entry", note: "teste" });
    expect(error).toBeNull();
    expect((await saldo(v, A)).stock).toBe(antes + 1);
  });

  it("não lança entrada na B", async () => {
    const antes = (await saldo(v, B)).stock;
    const { error } = await estoqueA.client
      .from("inventory_movements")
      .insert({ variant_id: v, store_id: B, quantity: 1, reason: "entry", note: "teste" });
    expect(error).not.toBeNull();
    expect((await saldo(v, B)).stock).toBe(antes);
  });

  it("não vê pedidos nem cadastros de clientes", async () => {
    expect(await pedidosVistos(estoqueA.client)).toEqual([]);
    expect(await perfisVistos(estoqueA.client)).toEqual([]);
  });
});

describe("superadmin", () => {
  it("vê os pedidos das duas lojas", async () => {
    expect(await pedidosVistos(admin.client)).toEqual([pedidoA, pedidoB].sort());
  });
});
