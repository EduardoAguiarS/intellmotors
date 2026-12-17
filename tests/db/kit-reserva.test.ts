import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, movimentar, novaLoja, novaVariacao } from "./helpers";

// Peças do kit: reserva no fechamento e baixa na instalação (0064). Banco só de testes.
let loja: string;
const kits: string[] = [];
const quotes: string[] = [];
const appts: string[] = [];

beforeAll(async () => {
  loja = await novaLoja("kit-reserva");
});
afterAll(async () => {
  if (appts.length) await db.from("appointments").delete().in("id", appts);
  if (quotes.length) await db.from("solar_quotes").delete().in("id", quotes);
  if (kits.length) await db.from("kit_items").delete().in("kit_id", kits);
  await limpar();
});

const productOf = async (variant: string) => (await db.from("product_variants").select("product_id").eq("id", variant).single()).data!.product_id;
const saldo = async (v: string) => (await db.from("store_stock").select("stock, reserved").eq("variant_id", v).eq("store_id", loja).maybeSingle()).data;

/** kit com uma peça (precisa `qtd`) e `saldo` dela na loja */
async function cenario(qtd: number, estoque: number) {
  const peca = await novaVariacao();
  const kitVar = await novaVariacao();
  const kit = await productOf(kitVar);
  kits.push(kit);
  expect((await db.from("kit_items").insert({ kit_id: kit, part_id: await productOf(peca), quantity: qtd, unit: "un" })).error).toBeNull();
  if (estoque > 0) expect(await movimentar(peca, loja, estoque, "entry")).toBeNull();
  const { data: q, error } = await db
    .from("solar_quotes")
    .insert({ source: "painel", store_id: loja, name: `${RUN} cliente`, whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", status: "analyzing", product_id: kit })
    .select("id")
    .single();
  if (error) throw error;
  quotes.push(q.id);
  return { peca, quote: q.id };
}
const fechar = (quote: string) => db.from("solar_quotes").update({ status: "won", closed_cents: 1000000 }).eq("id", quote);
async function instalacao(quote: string) {
  const start = new Date(Date.now() + 86400000);
  const { data, error } = await db
    .from("appointments")
    .insert({ kind: "instalacao", store_id: loja, quote_id: quote, title: `${RUN} instalação`, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 7200000).toISOString() })
    .select("id")
    .single();
  if (error) throw error;
  appts.push(data.id);
  return data.id;
}
const parte = async (quote: string) => (await db.from("solar_quote_parts").select("needed, reserved, status").eq("quote_id", quote).single()).data;

describe("peças do kit", () => {
  it("fechar reserva as peças; concluir a instalação dá baixa", async () => {
    const { peca, quote } = await cenario(3, 5);
    expect((await fechar(quote)).error).toBeNull();
    expect(await parte(quote)).toMatchObject({ needed: 3, reserved: 3, status: "reservado" });
    expect(await saldo(peca)).toMatchObject({ stock: 5, reserved: 3 });
    const ap = await instalacao(quote);
    expect((await db.from("appointments").update({ status: "concluido" }).eq("id", ap)).error).toBeNull();
    expect(await saldo(peca)).toMatchObject({ stock: 2, reserved: 0 });
    expect((await parte(quote))?.status).toBe("baixado");
    const { data: mov } = await db.from("inventory_movements").select("quantity, solar_quote_id").eq("variant_id", peca).lt("quantity", 0).single();
    expect(mov).toMatchObject({ quantity: -3, solar_quote_id: quote });
  });

  it("falta peça: reserva o que tem e não deixa concluir a instalação", async () => {
    const { peca, quote } = await cenario(3, 1);
    await fechar(quote);
    expect(await parte(quote)).toMatchObject({ needed: 3, reserved: 1 });
    const ap = await instalacao(quote);
    const { error } = await db.from("appointments").update({ status: "concluido" }).eq("id", ap);
    expect(error?.message).toContain("kit_part_missing");
    expect(await saldo(peca)).toMatchObject({ stock: 1, reserved: 1 });
    expect((await db.from("appointments").select("status").eq("id", ap).single()).data?.status).not.toBe("concluido");
  });

  it("kit + material avulso (B3): concluir a instalação dá baixa nos dois e trava a reserva", async () => {
    const { peca, quote } = await cenario(2, 2);
    const material = await novaVariacao();
    expect(await movimentar(material, loja, 10, "entry")).toBeNull();
    const item = await db.from("solar_quote_items").insert({ quote_id: quote, variant_id: material, quantity: 4, unit_price_cents: 1500 });
    expect(item.error).toBeNull();
    await fechar(quote);
    expect(await saldo(material)).toMatchObject({ stock: 10, reserved: 4 });
    const ap = await instalacao(quote);
    expect((await db.from("appointments").update({ status: "concluido" }).eq("id", ap)).error).toBeNull();
    expect(await saldo(peca)).toMatchObject({ stock: 0, reserved: 0 });
    expect(await saldo(material)).toMatchObject({ stock: 6, reserved: 0 });
    const { data: partes } = await db.from("solar_quote_parts").select("status").eq("quote_id", quote);
    expect((partes ?? []).map((p) => p.status)).toEqual(["baixado", "baixado"]);
    // depois da baixa, "Verificar estoque e reservar" não mexe mais
    expect((await db.rpc("solar_quote_refresh_parts", { p_quote: quote })).data).toBe("installed");
    await db.from("solar_quote_items").delete().eq("quote_id", quote);
  });

  it("sair de Fechado devolve a reserva", async () => {
    const { peca, quote } = await cenario(2, 4);
    await fechar(quote);
    expect(await saldo(peca)).toMatchObject({ reserved: 2 });
    await db.from("solar_quotes").update({ status: "sent" }).eq("id", quote);
    expect(await saldo(peca)).toMatchObject({ stock: 4, reserved: 0 });
    expect((await parte(quote))?.status).toBe("liberado");
  });
});
