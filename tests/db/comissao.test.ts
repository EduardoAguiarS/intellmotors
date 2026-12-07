import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, limparEquipe, novaEquipe, novaLoja, visitante, type Cliente } from "./helpers";

/*
 * Sigilo de salário e comissão (0069). Banco só de testes.
 * Dois vendedores com salário e comissão; um gestor de teste com "ver metas, vendas, salário e comissão da equipe".
 */

let v1: Cliente, v2: Cliente, gestor: Cliente;
let role = "";

beforeAll(async () => {
  const A = await novaLoja("comis");
  v1 = await novaEquipe("Vendedor", [A]);
  v2 = await novaEquipe("Vendedor", [A]);
  gestor = await novaEquipe("Vendedor", [A]);
  const { data } = await db.from("roles").insert({ name: RUN + "-gestor-comissao" }).select("id").single().throwOnError();
  role = (data as { id: string }).id;
  await db
    .from("role_permissions")
    .insert([["staff", "read"], ["staff", "team"]].map(([module, action]) => ({ role_id: role, module, action })))
    .throwOnError();
  await db.from("staff_users").update({ role_id: role }).eq("user_id", gestor.id).throwOnError();
  await db
    .from("staff_compensation")
    .insert([
      { user_id: v1.id, salary_cents: 200000, commission_mob_bp: 250, commission_sol_bp: 150, min_kind: "count", min_value: 3 },
      { user_id: v2.id, salary_cents: 300000, commission_mob_bp: 300, commission_sol_bp: 300, min_kind: "none", min_value: 0 },
    ])
    .throwOnError();
});

afterAll(async () => {
  const ids = [v1?.id, v2?.id].filter(Boolean) as string[];
  if (ids.length) await db.from("staff_compensation").delete().in("user_id", ids);
  await limparEquipe();
  if (role) {
    await db.from("role_permissions").delete().eq("role_id", role);
    await db.from("roles").delete().eq("id", role);
  }
  await limpar();
});

const vistos = async (c: Cliente["client"]) =>
  ((await c.from("staff_compensation").select("user_id").in("user_id", [v1.id, v2.id])).data ?? []).map((r) => r.user_id).sort();

describe("sigilo de salário e comissão", () => {
  it("cada vendedor lê só a própria linha", async () => {
    expect(await vistos(v1.client)).toEqual([v1.id]);
    expect(await vistos(v2.client)).toEqual([v2.id]);
  });

  it("o gestor (ver a equipe toda) lê todas", async () => {
    expect(await vistos(gestor.client)).toEqual([v1.id, v2.id].sort());
  });

  it("ninguém grava pela API: só o servidor", async () => {
    await v1.client.from("staff_compensation").update({ salary_cents: 999999 }).eq("user_id", v1.id);
    const { data } = await db.from("staff_compensation").select("salary_cents").eq("user_id", v1.id).single();
    expect(data?.salary_cents).toBe(200000);
  });

  it("visitante não lê nada", async () => {
    const { data } = await visitante().from("staff_compensation").select("user_id");
    expect(data ?? []).toEqual([]);
  });
});
