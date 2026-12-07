import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, movimentar, novaLoja, novaVariacao } from "./helpers";

/*
 * Material que chega reserva sozinho para os pedidos Fechados que esperavam (0068). Banco só de testes.
 * Dois pedidos sem estoque precisam de 3 cada; entram 4: o mais antigo fica com 3 e o outro com 1.
 */

let loja: string, peca: string;
const quotes: string[] = [];

const reservadoDe = async (q: string) =>
  (await db.from("solar_quote_parts").select("reserved").eq("quote_id", q).eq("variant_id", peca).maybeSingle()).data?.reserved;

async function pedido(nome: string) {
  const { data } = await db
    .from("solar_quotes")
    .insert({ source: "painel", store_id: loja, name: `${RUN} ${nome}`, whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", status: "analyzing" })
    .select("id")
    .single()
    .throwOnError();
  const id = (data as { id: string }).id;
  quotes.push(id);
  await db.from("solar_quote_items").insert({ quote_id: id, variant_id: peca, quantity: 3, unit_price_cents: 1000 }).throwOnError();
  await db.from("solar_quotes").update({ status: "won" }).eq("id", id).throwOnError();
  return id;
}

beforeAll(async () => {
  loja = await novaLoja("compra");
  peca = await novaVariacao();
});

afterAll(async () => {
  if (quotes.length) {
    await db.from("solar_quote_parts").delete().in("quote_id", quotes);
    await db.from("solar_quote_items").delete().in("quote_id", quotes);
    await db.from("solar_quotes").delete().in("id", quotes);
  }
  await limpar();
});

describe("material que chega", () => {
  it("reserva sozinho para os pedidos Fechados, do mais antigo para o mais novo", async () => {
    const q1 = await pedido("primeiro");
    const q2 = await pedido("segundo");
    expect(await reservadoDe(q1)).toBe(0);
    expect(await reservadoDe(q2)).toBe(0);
    await movimentar(peca, loja, 4);
    expect(await reservadoDe(q1)).toBe(3);
    expect(await reservadoDe(q2)).toBe(1);
    const { data } = await db.from("store_stock").select("stock, reserved").eq("store_id", loja).eq("variant_id", peca).single();
    expect(data).toMatchObject({ stock: 4, reserved: 4 });
  });

  it("não reserva além do que cada pedido precisa", async () => {
    await movimentar(peca, loja, 10);
    expect(await reservadoDe(quotes[0])).toBe(3);
    expect(await reservadoDe(quotes[1])).toBe(3);
    const { data } = await db.from("store_stock").select("reserved").eq("store_id", loja).eq("variant_id", peca).single();
    expect(data?.reserved).toBe(6);
  });
});
