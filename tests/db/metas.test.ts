import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, limpar, novaLoja, novoCliente, visitante } from "./helpers";

// Metas do mês (0065): só a equipe lê. Banco só de testes.
let loja: string;
beforeAll(async () => {
  loja = await novaLoja("metas");
  expect((await db.from("store_goals").upsert({ store_id: loja, mobilidade_cents: 5000000, solar_cents: 8000000 })).error).toBeNull();
});
afterAll(limpar);

describe("metas do mês", () => {
  it("visitante e cliente não leem as metas", async () => {
    const { data: anon } = await visitante().from("store_goals").select("store_id").eq("store_id", loja);
    expect(anon ?? []).toEqual([]);
    const c = await novoCliente({ completo: false });
    const { data: cli } = await c.client.from("store_goals").select("store_id").eq("store_id", loja);
    expect(cli ?? []).toEqual([]);
  });
  it("recusa meta negativa", async () => {
    expect((await db.from("store_goals").update({ solar_cents: -1 }).eq("store_id", loja)).error).not.toBeNull();
  });
});
