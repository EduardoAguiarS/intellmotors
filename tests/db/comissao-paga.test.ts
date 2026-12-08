import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, limparEquipe, movimentar, novaEquipe, novaLoja, novaVariacao, type Cliente } from "./helpers";

/* Comissão paga (sigilo) e instalação reaberta devolvendo as peças (0076). Banco só de testes. */

let loja: string, peca: string;
let quote = "", ap = "";
let v1: Cliente, v2: Cliente;

const saldo = async () =>
  (await db.from("store_stock").select("stock, reserved").eq("store_id", loja).eq("variant_id", peca).single()).data;
const parte = async () =>
  (await db.from("solar_quote_parts").select("status, reserved").eq("quote_id", quote).eq("variant_id", peca).single()).data;

beforeAll(async () => {
  loja = await novaLoja("reabrir");
  peca = await novaVariacao();
  await movimentar(peca, loja, 5);
  const { data: q } = await db
    .from("solar_quotes")
    .insert({ source: "painel", store_id: loja, name: `${RUN} cliente`, whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", status: "analyzing" })
    .select("id")
    .single()
    .throwOnError();
  quote = (q as { id: string }).id;
  await db.from("solar_quote_items").insert({ quote_id: quote, variant_id: peca, quantity: 2, unit_price_cents: 1000 }).throwOnError();
  await db.from("solar_quotes").update({ status: "won" }).eq("id", quote).throwOnError();
  const ini = new Date(Date.now() - 3 * 3600_000);
  const { data: a } = await db
    .from("appointments")
    .insert({ kind: "instalacao", store_id: loja, title: `${RUN} instalação`, starts_at: ini.toISOString(), ends_at: new Date(ini.getTime() + 3600_000).toISOString(), quote_id: quote })
    .select("id")
    .single()
    .throwOnError();
  ap = (a as { id: string }).id;
  v1 = await novaEquipe("Vendedor", [loja]);
  v2 = await novaEquipe("Vendedor", [loja]);
  await db
    .from("commission_payouts")
    .insert([
      { user_id: v1.id, month: "2026-01", commission_cents: 1000 },
      { user_id: v2.id, month: "2026-01", commission_cents: 2000 },
    ])
    .throwOnError();
});

afterAll(async () => {
  if (ap) await db.from("appointments").delete().eq("id", ap);
  if (quote) {
    await db.from("solar_quote_parts").delete().eq("quote_id", quote);
    await db.from("solar_quote_items").delete().eq("quote_id", quote);
    await db.from("solar_quotes").delete().eq("id", quote);
  }
  await limparEquipe();
  await limpar();
});

describe("instalação reaberta", () => {
  it("concluir dá baixa nas peças", async () => {
    expect(await saldo()).toMatchObject({ stock: 5, reserved: 2 });
    await db.from("appointments").update({ status: "concluido" }).eq("id", ap).throwOnError();
    expect(await saldo()).toMatchObject({ stock: 3, reserved: 0 });
    expect(await parte()).toMatchObject({ status: "baixado" });
  });

  it("reabrir devolve as peças e volta a reservar para o pedido", async () => {
    await db.from("appointments").update({ status: "agendado" }).eq("id", ap).throwOnError();
    expect(await saldo()).toMatchObject({ stock: 5, reserved: 2 });
    expect(await parte()).toMatchObject({ status: "reservado", reserved: 2 });
  });
});

describe("comissão paga", () => {
  it("cada vendedor lê só o próprio pagamento", async () => {
    const { data } = await v1.client.from("commission_payouts").select("user_id").in("user_id", [v1.id, v2.id]);
    expect((data ?? []).map((r) => r.user_id)).toEqual([v1.id]);
  });

  it("ninguém grava pela API", async () => {
    await v1.client.from("commission_payouts").update({ commission_cents: 999999 }).eq("user_id", v1.id);
    const { data } = await db.from("commission_payouts").select("commission_cents").eq("user_id", v1.id).single();
    expect(data?.commission_cents).toBe(1000);
  });
});
