import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { DELETED_NAME, anonymizeAccount, openOrders } from "@/lib/account-deletion";
import { exportAccountData } from "@/lib/account-export";
import { carrinho, db, fazerPedido, limpar, movimentar, novaLoja, novaVariacaoAtiva, novoCliente, type Cliente } from "./helpers";

/*
 * Baixar meus dados e excluir a conta (LGPD · 0049 · ROADMAP F1). Banco só de testes.
 * Cliente com pedido entregue, carrinho, avise-me e chamado de garantia.
 */

let S: string, v: string, pedido: string, ticket: string, solar: string;
let c: Cliente;

beforeAll(async () => {
  S = await novaLoja("s", { online: true });
  v = await novaVariacaoAtiva();
  await movimentar(v, S, 5);
  c = await novoCliente();
  pedido = await fazerPedido(c, S, v);
  await carrinho(c.id, S, [[v, 1]]);
  const a = await db.from("stock_alerts").insert({ user_id: c.id, variant_id: v, store_id: S, email: c.email });
  if (a.error) throw a.error;
  const t = await db
    .from("support_tickets")
    .insert({ user_id: c.id, type: "warranty", description: "Bateria não carrega", name: "Cliente Teste", email: c.email, whatsapp: "5518999990000", store_id: S })
    .select("id")
    .single();
  if (t.error) throw t.error;
  ticket = t.data.id;
  const sq = await db
    .from("solar_quotes")
    .insert({ user_id: c.id, store_id: S, name: "Cliente Teste", whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", bill_path: `teste/${c.id}.webp` })
    .select("id")
    .single();
  if (sq.error) throw sq.error;
  solar = sq.data.id;
});
afterAll(async () => {
  await db.from("staff_notifications").delete().eq("url", `/admin/solar/${solar}`);
  await db.from("solar_quotes").delete().eq("store_id", S);
  await limpar();
});

describe("pedido em andamento impede excluir", () => {
  it("pedido aguardando pagamento conta como em andamento; entregue não", async () => {
    expect(await openOrders(db, c.id)).toHaveLength(1);
    await db.rpc("mark_order_paid", { p_order: pedido });
    await db.from("orders").update({ status: "delivered" }).eq("id", pedido);
    expect(await openOrders(db, c.id)).toEqual([]);
  });
});

describe("baixar meus dados", () => {
  it("traz cadastro, pedidos com itens, chamados e e-mail", async () => {
    const d = await exportAccountData(db, c.id, c.email);
    expect(d.conta.email).toBe(c.email);
    expect(d.cadastro?.full_name).toBe("Cliente Teste");
    expect(d.pedidos).toHaveLength(1);
    expect(d.chamados).toHaveLength(1);
    expect(d.avise_me).toHaveLength(1);
    expect(d.orcamentos_energia_solar).toHaveLength(1);
  });
});

describe("excluir a conta", () => {
  it("apaga o que é pessoal, mantém pedido e chamado sem contato, e o login antigo para de funcionar", async () => {
    await anonymizeAccount(db, c.id);

    const { data: p } = await db.from("profiles").select("full_name, cpf, whatsapp, street, deleted_at, marketing_opt_in").eq("id", c.id).single();
    expect(p).toMatchObject({ full_name: DELETED_NAME, cpf: null, whatsapp: null, street: null, marketing_opt_in: false });
    expect(p?.deleted_at).toBeTruthy();

    expect((await db.from("carts").select("id").eq("user_id", c.id)).data).toEqual([]);
    expect((await db.from("stock_alerts").select("id").eq("user_id", c.id)).data).toEqual([]);

    const { data: o } = await db.from("orders").select("status, total_cents").eq("id", pedido).single();
    expect(o?.status).toBe("delivered");

    const { data: t } = await db.from("support_tickets").select("name, email, whatsapp, description").eq("id", ticket).single();
    expect(t).toMatchObject({ name: DELETED_NAME, email: null, whatsapp: null, description: "Bateria não carrega" });

    const fresh = createClient(process.env.SUPABASE_TEST_URL!, process.env.SUPABASE_TEST_ANON_KEY!, { auth: { persistSession: false } });
    const { error } = await fresh.auth.signInWithPassword({ email: c.email, password: c.password });
    expect(error).not.toBeNull();
  });
});

describe("excluir a conta: orçamento de energia solar", () => {
  it("fica como histórico, sem contato e sem a conta de luz", async () => {
    const { data } = await db.from("solar_quotes").select("name, whatsapp, email, bill_path, anonymized_at, status").eq("id", solar).single();
    expect(data).toMatchObject({ name: DELETED_NAME, whatsapp: null, email: null, bill_path: null, status: "new" });
    expect(data?.anonymized_at).toBeTruthy();
  });
});
