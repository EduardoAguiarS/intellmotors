import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, movimentar, novaLoja, novaVariacao, visitante } from "./helpers";

/*
 * Materiais do orçamento solar (0067). Banco só de testes.
 * Pedido SEM kit, com 5 unidades de uma peça avulsa; a loja tem 3. Fechado reserva 3 (faltam 2); chega mais 4 e
 * "Verificar estoque e reservar" completa; mudar a quantidade ajusta; sair de Fechado devolve tudo.
 */

let loja: string, peca: string;
let quote = "";

const reservado = async () =>
  (await db.from("store_stock").select("reserved").eq("store_id", loja).eq("variant_id", peca).maybeSingle()).data?.reserved ?? 0;
const parte = async () =>
  (await db.from("solar_quote_parts").select("needed, reserved, status").eq("quote_id", quote).eq("variant_id", peca).maybeSingle()).data;

beforeAll(async () => {
  loja = await novaLoja("mat");
  peca = await novaVariacao();
  await movimentar(peca, loja, 3);
  const { data } = await db
    .from("solar_quotes")
    .insert({ source: "painel", store_id: loja, name: `${RUN} cliente`, whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", status: "analyzing" })
    .select("id")
    .single()
    .throwOnError();
  quote = (data as { id: string }).id;
  await db.from("solar_quote_items").insert({ quote_id: quote, variant_id: peca, quantity: 5, unit_price_cents: 2000 }).throwOnError();
});

afterAll(async () => {
  if (quote) {
    await db.from("solar_quote_parts").delete().eq("quote_id", quote);
    await db.from("solar_quote_items").delete().eq("quote_id", quote);
    await db.from("solar_quotes").delete().eq("id", quote);
  }
  await limpar();
});

describe("materiais do orçamento solar", () => {
  it("Fechado sem kit reserva os materiais avulsos (só o que há no estoque)", async () => {
    await db.from("solar_quotes").update({ status: "won" }).eq("id", quote).throwOnError();
    expect(await parte()).toMatchObject({ needed: 5, reserved: 3, status: "reservado" });
    expect(await reservado()).toBe(3);
  });

  it("chegou material: verificar e reservar completa a reserva", async () => {
    await movimentar(peca, loja, 4);
    const { data } = await db.rpc("solar_quote_refresh_parts", { p_quote: quote });
    expect(data).toBe("ok");
    expect(await parte()).toMatchObject({ needed: 5, reserved: 5, status: "reservado" });
    expect(await reservado()).toBe(5);
  });

  it("mudar a quantidade e verificar de novo ajusta a reserva", async () => {
    await db.from("solar_quote_items").update({ quantity: 2 }).eq("quote_id", quote).eq("variant_id", peca).throwOnError();
    await db.rpc("solar_quote_refresh_parts", { p_quote: quote });
    expect(await parte()).toMatchObject({ needed: 2, reserved: 2 });
    expect(await reservado()).toBe(2);
  });

  it("sair de Fechado devolve a reserva; pedido não fechado não reserva", async () => {
    await db.from("solar_quotes").update({ status: "sent" }).eq("id", quote).throwOnError();
    expect(await reservado()).toBe(0);
    const { data } = await db.rpc("solar_quote_refresh_parts", { p_quote: quote });
    expect(data).toBe("not_won");
  });

  it("visitante não lê os materiais", async () => {
    const { data } = await visitante().from("solar_quote_items").select("quote_id").eq("quote_id", quote);
    expect(data ?? []).toEqual([]);
  });
});
