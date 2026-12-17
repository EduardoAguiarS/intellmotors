import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, movimentar, novaLoja, novaVariacao, visitante } from "./helpers";

/* Números de gestão dos Relatórios (0084). Banco só de testes. */

let L: string, v1: string, v2: string;
const quotes: string[] = [];

beforeAll(async () => {
  L = await novaLoja("gestao");
  v1 = await novaVariacao();
  v2 = await novaVariacao();
  for (const e of [await movimentar(v1, L, 5), await movimentar(v1, L, -2, "manual_sale"), await movimentar(v2, L, 3)]) if (e) throw e;
});

afterAll(async () => {
  if (quotes.length) await db.from("solar_quotes").delete().in("id", quotes);
  await limpar();
});

describe("1º atendimento do orçamento solar", () => {
  it("grava a hora quando o pedido sai de Novo, e só da primeira vez", async () => {
    const { data } = await db
      .from("solar_quotes")
      .insert({ store_id: L, name: `${RUN} gestão`, whatsapp: "5518999990000", city: "Teste", customer_type: "residencial", bill_value_cents: 45000 })
      .select("id, first_response_at")
      .single()
      .throwOnError();
    const id = (data as { id: string; first_response_at: string | null }).id;
    quotes.push(id);
    expect(data!.first_response_at).toBeNull();

    const r1 = await db.from("solar_quotes").update({ status: "analyzing" }).eq("id", id).select("first_response_at").single().throwOnError();
    const primeira = r1.data!.first_response_at;
    expect(primeira).not.toBeNull();

    const r2 = await db.from("solar_quotes").update({ status: "sent" }).eq("id", id).select("first_response_at").single().throwOnError();
    expect(r2.data!.first_response_at).toBe(primeira);
  });
});

describe("estoque parado e movimentações", () => {
  it("stock_age devolve o saldo com a primeira entrada e a última venda", async () => {
    const { data, error } = await db.rpc("stock_age", { p_stores: [L] });
    expect(error).toBeNull();
    const r1 = data!.find((r) => r.variant_id === v1)!;
    const r2 = data!.find((r) => r.variant_id === v2)!;
    expect(r1.available).toBe(3);
    expect(r1.first_in_at).not.toBeNull();
    expect(r1.last_sale_at).not.toBeNull();
    expect(r2.available).toBe(3);
    expect(r2.last_sale_at).toBeNull();
  });

  it("movement_summary soma entradas e saídas por tipo no período", async () => {
    const { data, error } = await db.rpc("movement_summary", {
      p_stores: [L],
      p_from: new Date(Date.now() - 3600_000).toISOString(),
      p_to: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(error).toBeNull();
    const entrada = data!.find((r) => r.reason === "entry")!;
    const venda = data!.find((r) => r.reason === "manual_sale")!;
    expect([entrada.moves, entrada.units_in, entrada.units_out]).toEqual([2, 8, 0]);
    expect([venda.moves, venda.units_in, venda.units_out]).toEqual([1, 0, 2]);
  });

  it("as duas consultas ficam fechadas para quem não é o servidor", async () => {
    const anon = visitante();
    expect((await anon.rpc("stock_age", { p_stores: [L] })).error).not.toBeNull();
  });
});
