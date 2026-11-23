import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, limparEquipe, novaEquipe, novaLoja, novoCliente, visitante, type Cliente } from "./helpers";

/*
 * Orçamento de energia solar (0051). Banco só de testes.
 * Pedidos são gravados pelo servidor (chave de serviço), como o formulário fará. Lojas A e B.
 * Cargo de teste com a área "solar"; o Vendedor padrão não tem essa área.
 */

let A: string, B: string;
let c1: Cliente, vendedorB: Cliente, solarB: Cliente, admin: Cliente;
let pedidoA: string, pedidoB: string;
let cargoSolar: string;
const perguntasCriadas: string[] = [];

const novoPedido = async (store_id: string, extra: Record<string, unknown> = {}) => {
  const { data, error } = await db
    .from("solar_quotes")
    .insert({ store_id, name: "Maria Teste", whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", bill_value_cents: 45000, ...extra })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
};

beforeAll(async () => {
  A = await novaLoja("solar-a", { online: true });
  B = await novaLoja("solar-b", { online: true });
  c1 = await novoCliente();
  const { data: cargo, error } = await db.from("roles").insert({ name: `${RUN} Solar`, is_superadmin: false }).select("id").single();
  if (error) throw error;
  cargoSolar = cargo.id;
  const { error: pe } = await db.from("role_permissions").insert([
    { role_id: cargoSolar, module: "solar", action: "read" },
    { role_id: cargoSolar, module: "solar", action: "write" },
  ]);
  if (pe) throw pe;
  vendedorB = await novaEquipe("Vendedor", [B]);
  // cargo próprio do teste: o ajudante procura o cargo pelo nome (o tipo só lista os 3 cargos padrão)
  solarB = await novaEquipe(`${RUN} Solar` as Parameters<typeof novaEquipe>[0], [B]);
  admin = await novaEquipe("Superadmin", "todas");
  pedidoA = await novoPedido(A, { user_id: c1.id });
  pedidoB = await novoPedido(B);
});

afterAll(async () => {
  await db.from("staff_notifications").delete().in("url", [`/admin/solar/${pedidoA}`, `/admin/solar/${pedidoB}`]);
  await db.from("solar_quotes").delete().in("store_id", [A, B]);
  if (perguntasCriadas.length) await db.from("solar_questions").delete().in("id", perguntasCriadas);
  await limparEquipe();
  await db.from("role_permissions").delete().eq("role_id", cargoSolar);
  await db.from("roles").delete().eq("id", cargoSolar);
  await limpar();
});

const vistos = async (c: Cliente["client"]) =>
  ((await c.from("solar_quotes").select("id").in("id", [pedidoA, pedidoB])).data ?? []).map((p) => p.id).sort();

describe("regras do pedido", () => {
  it("recusa pedido sem foto e sem consumo/valor da conta", async () => {
    const { error } = await db
      .from("solar_quotes")
      .insert({ store_id: A, name: "Sem Conta", whatsapp: "5518999990000", city: "Teste", customer_type: "rural" });
    expect(error).not.toBeNull();
  });

  it("aceita só com o consumo em kWh", async () => {
    const id = await novoPedido(A, { bill_value_cents: null, bill_kwh: 350 });
    expect(id).toBeTruthy();
  });

  it("numera os pedidos e cria o aviso da equipe na loja do pedido", async () => {
    const { data: p } = await db.from("solar_quotes").select("number, code").eq("id", pedidoB).single();
    expect(p?.number).toBeGreaterThan(0);
    expect(p?.code).toMatch(/^SOL-[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/);
    const { data: n } = await db.from("staff_notifications").select("topic, store_id, title").eq("url", `/admin/solar/${pedidoB}`);
    expect(n).toHaveLength(1);
    expect(n?.[0]).toMatchObject({ topic: "solar", store_id: B });
    expect(n?.[0].title).toContain("Orçamento solar SOL-");
  });
});

describe("quem vê e quem altera", () => {
  it("visitante não lê pedidos e não grava pelo navegador", async () => {
    const anon = visitante();
    expect(await vistos(anon)).toEqual([]);
    const { error } = await anon
      .from("solar_quotes")
      .insert({ store_id: A, name: "Robô", whatsapp: "5518999990000", city: "X", customer_type: "residencial", bill_kwh: 100 });
    expect(error).not.toBeNull();
  });

  it("visitante lê só as perguntas ativas", async () => {
    const { data: off, error } = await db
      .from("solar_questions")
      .insert({ label: `${RUN} desligada`, kind: "text", active: false })
      .select("id")
      .single();
    if (error) throw error;
    perguntasCriadas.push(off.id);
    const { data } = await visitante().from("solar_questions").select("id, active");
    expect((data ?? []).every((x) => x.active)).toBe(true);
    expect((data ?? []).some((x) => x.id === off.id)).toBe(false);
  });

  it("cliente vê só o próprio pedido e não muda o status", async () => {
    expect(await vistos(c1.client)).toEqual([pedidoA]);
    const { data } = await c1.client.from("solar_quotes").update({ status: "won" }).eq("id", pedidoA).select("id");
    expect(data ?? []).toEqual([]);
  });

  it("vendedor sem a área Energia solar não vê pedidos", async () => {
    expect(await vistos(vendedorB.client)).toEqual([]);
  });

  it("equipe de Energia solar da loja B vê e altera só os pedidos da B", async () => {
    expect(await vistos(solarB.client)).toEqual([pedidoB]);
    const ok = await solarB.client.from("solar_quotes").update({ status: "analyzing" }).eq("id", pedidoB).select("id");
    expect(ok.data).toHaveLength(1);
    const outra = await solarB.client.from("solar_quotes").update({ status: "won" }).eq("id", pedidoA).select("id");
    expect(outra.data ?? []).toEqual([]);
  });

  it("equipe de Energia solar cadastra pergunta; vendedor não", async () => {
    const { data, error } = await solarB.client
      .from("solar_questions")
      .insert({ label: `${RUN} pergunta`, kind: "yes_no" })
      .select("id")
      .single();
    expect(error).toBeNull();
    if (data) perguntasCriadas.push(data.id);
    const v = await vendedorB.client.from("solar_questions").insert({ label: `${RUN} nao pode`, kind: "yes_no" }).select("id");
    expect(v.error).not.toBeNull();
  });

  it("superadmin vê os pedidos das duas lojas", async () => {
    expect(await vistos(admin.client)).toEqual([pedidoA, pedidoB].sort());
  });
});
