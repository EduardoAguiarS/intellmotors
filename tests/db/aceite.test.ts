import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, limpar, novoCliente, type Cliente } from "./helpers";

// Aceite dos Termos e da Política + ofertas (0048 · ROADMAP F1). Banco só de testes.

let c1: Cliente, c2: Cliente;

beforeAll(async () => {
  c1 = await novoCliente();
  c2 = await novoCliente();
  // o servidor registra o aceite com a chave de serviço (src/lib/legal-consent.ts)
  const { error } = await db.from("legal_acceptances").insert({ user_id: c1.id, version: "T0-P0", source: "signup" });
  if (error) throw error;
});
afterAll(limpar);

describe("aceite e ofertas", () => {
  it("ofertas começam desligadas", async () => {
    const { data } = await db.from("profiles").select("marketing_opt_in").eq("id", c1.id).single();
    expect(data?.marketing_opt_in).toBe(false);
  });

  it("cliente vê só o próprio histórico de aceites", async () => {
    const meus = (await c1.client.from("legal_acceptances").select("user_id")).data ?? [];
    expect(meus.length).toBe(1);
    expect(meus.every((r) => r.user_id === c1.id)).toBe(true);
    const doOutro = (await c2.client.from("legal_acceptances").select("id").eq("user_id", c1.id)).data ?? [];
    expect(doOutro).toEqual([]);
  });

  it("cliente não consegue registrar aceite por conta própria", async () => {
    const { error } = await c2.client.from("legal_acceptances").insert({ user_id: c2.id, version: "T0-P0", source: "signup" });
    expect(error).not.toBeNull();
  });

  it("origem do aceite só aceita os valores conhecidos", async () => {
    const { error } = await db.from("legal_acceptances").insert({ user_id: c1.id, version: "T0-P0", source: "qualquer" as "signup" });
    expect(error).not.toBeNull();
  });
});
