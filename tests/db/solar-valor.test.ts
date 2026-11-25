import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, novaLoja } from "./helpers";

// Valores da venda solar (0062). Banco só de testes.
let loja: string;
const ids: string[] = [];
beforeAll(async () => {
  loja = await novaLoja("solar-valor");
});
afterAll(async () => {
  await db.from("solar_quotes").delete().in("id", ids);
  await limpar();
});

const novo = async () => {
  const { data, error } = await db
    .from("solar_quotes")
    .insert({ source: "painel", store_id: loja, name: `${RUN} cliente`, whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", status: "analyzing" })
    .select("id")
    .single();
  if (error) throw error;
  ids.push(data.id);
  return data.id;
};
const ler = async (id: string) => (await db.from("solar_quotes").select("status, closed_at, closed_cents").eq("id", id).single()).data;

describe("valores da venda solar", () => {
  it("ir para Fechado grava a data do fechamento", async () => {
    const id = await novo();
    expect((await ler(id))?.closed_at).toBeNull();
    expect((await db.from("solar_quotes").update({ status: "won", closed_cents: 2500000 }).eq("id", id)).error).toBeNull();
    const q = await ler(id);
    expect(q?.closed_at).not.toBeNull();
    expect(q?.closed_cents).toBe(2500000);
  });

  it("sair de Fechado apaga a data", async () => {
    const id = await novo();
    await db.from("solar_quotes").update({ status: "won", closed_cents: 1000000 }).eq("id", id);
    await db.from("solar_quotes").update({ status: "sent" }).eq("id", id);
    expect((await ler(id))?.closed_at).toBeNull();
  });

  it("recusa valor negativo", async () => {
    const id = await novo();
    expect((await db.from("solar_quotes").update({ closed_cents: -1 }).eq("id", id)).error).not.toBeNull();
  });
});
