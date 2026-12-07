import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  RUN,
  db,
  fazerPedido,
  limpar,
  limparEquipe,
  movimentar,
  novaEquipe,
  novaLoja,
  novaVariacaoAtiva,
  novoCliente,
  type Cliente,
} from "./helpers";

/*
 * Vendedor da venda e sigilo entre vendedores (0066, decisões de 05/12/2026). Banco só de testes.
 * Loja A. Três pedidos do mesmo cliente: p0 sem vendedor (compra do site), p1 do vendedor 1 e p2 do vendedor 2.
 * Cargos de teste: "gestor" (ver a equipe toda e atribuir/trocar) e "solar" (ver a equipe toda, sem a troca de gestor).
 */

let A: string;
let v1: Cliente, v2: Cliente, gestor: Cliente, solar: Cliente, admin: Cliente;
let p0: string, p1: string, p2: string;
let quote = "";
const cargos: string[] = [];

async function novoCargo(nome: string, perms: [string, string][]) {
  const { data } = await db.from("roles").insert({ name: RUN + "-" + nome }).select("id").single().throwOnError();
  const id = (data as { id: string }).id;
  cargos.push(id);
  await db.from("role_permissions").insert(perms.map(([module, action]) => ({ role_id: id, module, action }))).throwOnError();
  return id;
}

beforeAll(async () => {
  A = await novaLoja("vend", { online: true });
  const v = await novaVariacaoAtiva();
  await movimentar(v, A, 5);
  const c = await novoCliente();
  p0 = await fazerPedido(c, A, v);
  p1 = await fazerPedido(c, A, v);
  p2 = await fazerPedido(c, A, v);
  v1 = await novaEquipe("Vendedor", [A]);
  v2 = await novaEquipe("Vendedor", [A]);
  gestor = await novaEquipe("Vendedor", [A]);
  solar = await novaEquipe("Vendedor", [A]);
  admin = await novaEquipe("Superadmin", "todas");

  const gestorRole = await novoCargo("gestor", [
    ["orders", "read"], ["orders", "write"], ["orders", "team"], ["orders", "assign_seller"],
    ["solar", "read"], ["solar", "write"], ["solar", "team"], ["solar", "assign_seller"],
  ]);
  const solarRole = await novoCargo("solar", [["solar", "read"], ["solar", "write"], ["solar", "team"]]);
  await db.from("staff_users").update({ role_id: gestorRole }).eq("user_id", gestor.id).throwOnError();
  await db.from("staff_users").update({ role_id: solarRole }).eq("user_id", solar.id).throwOnError();

  // o servidor (chave de serviço) grava o vendedor
  await db.from("orders").update({ seller_id: v1.id }).eq("id", p1).throwOnError();
  await db.from("orders").update({ seller_id: v2.id }).eq("id", p2).throwOnError();

  const { data: q } = await db
    .from("solar_quotes")
    .insert({
      store_id: A, name: "Teste Vendedor", whatsapp: "5518999990000", city: "Teste", customer_type: "residencial",
      bill_kwh: 300, status: "won", closed_cents: 1000000, handled_by: v1.id, source: "painel",
    })
    .select("id")
    .single()
    .throwOnError();
  quote = (q as { id: string }).id;
});

afterAll(async () => {
  if (quote) await db.from("solar_quotes").delete().eq("id", quote);
  await limparEquipe();
  if (cargos.length) {
    await db.from("role_permissions").delete().in("role_id", cargos);
    await db.from("roles").delete().in("id", cargos);
  }
  await limpar();
});

const vistos = async (cl: Cliente["client"]) =>
  ((await cl.from("orders").select("id").in("id", [p0, p1, p2])).data ?? []).map((o) => o.id).sort();

describe("sigilo entre vendedores (pedidos)", () => {
  it("vendedor vê as vendas dele e as do site ainda sem vendedor", async () => {
    expect(await vistos(v1.client)).toEqual([p0, p1].sort());
    expect(await vistos(v2.client)).toEqual([p0, p2].sort());
  });

  it("não lê os itens nem o pagamento da venda do colega", async () => {
    const { data: itens } = await v1.client.from("order_items").select("order_id").eq("order_id", p2);
    expect(itens).toEqual([]);
    const { data: pags } = await v1.client.from("payments").select("order_id").eq("order_id", p2);
    expect(pags).toEqual([]);
  });

  it("gestor (ver a equipe toda) e superadmin veem todas", async () => {
    expect(await vistos(gestor.client)).toEqual([p0, p1, p2].sort());
    expect(await vistos(admin.client)).toEqual([p0, p1, p2].sort());
  });
});

describe("quem muda o vendedor", () => {
  it("o servidor gravou o vendedor", async () => {
    const { data } = await db.from("orders").select("id, seller_id").in("id", [p1, p2]);
    const por = new Map((data ?? []).map((o) => [o.id, o.seller_id]));
    expect(por.get(p1)).toBe(v1.id);
    expect(por.get(p2)).toBe(v2.id);
  });

  it("pela API, com a pessoa logada, ninguém troca o vendedor (nem gestor nem superadmin)", async () => {
    for (const quem of [gestor, admin]) {
      const { error } = await quem.client.from("orders").update({ seller_id: quem.id }).eq("id", p0);
      expect(error?.message).toContain("seller_change_server_only");
    }
    const { data } = await db.from("orders").select("seller_id").eq("id", p0).single();
    expect(data?.seller_id).toBeNull();
  });
});

describe("responsável do orçamento solar fechado", () => {
  it("sem a permissão de gestor, não troca o responsável", async () => {
    const { error } = await solar.client.from("solar_quotes").update({ handled_by: solar.id }).eq("id", quote);
    expect(error?.message).toContain("solar_owner_locked");
  });

  it("o gestor troca", async () => {
    const { error } = await gestor.client.from("solar_quotes").update({ handled_by: gestor.id }).eq("id", quote);
    expect(error).toBeNull();
    const { data } = await db.from("solar_quotes").select("handled_by").eq("id", quote).single();
    expect(data?.handled_by).toBe(gestor.id);
  });
});
