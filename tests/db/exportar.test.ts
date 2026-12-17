import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db } from "./helpers";

/* Permissão especial "Exportar" nos cargos (0083). Banco só de testes. */

let cargo: string;

beforeAll(async () => {
  const { data } = await db.from("roles").insert({ name: `${RUN} cargo exportar` }).select("id").single().throwOnError();
  cargo = (data as { id: string }).id;
});

afterAll(async () => {
  await db.from("role_permissions").delete().eq("role_id", cargo);
  await db.from("roles").delete().eq("id", cargo);
});

describe("permissão Exportar", () => {
  it("o cargo aceita 'export' em pedidos, solar e clientes", async () => {
    const rows = ["orders", "solar", "customers"].map((module) => ({ role_id: cargo, module, action: "export" }));
    expect((await db.from("role_permissions").insert(rows)).error).toBeNull();
  });

  it("ação desconhecida continua recusada", async () => {
    const { error } = await db.from("role_permissions").insert({ role_id: cargo, module: "orders", action: "baixar" });
    expect(error).not.toBeNull();
  });

  it("todo cargo que vê relatórios ou clientes já recebeu 'export' (nada mudou de surpresa)", async () => {
    const { data } = await db.from("role_permissions").select("role_id, module, action, role:roles!inner(name, is_superadmin)").in("module", ["orders", "solar", "customers"]);
    const rows = (data ?? []) as unknown as { role_id: string; module: string; action: string; role: { name: string; is_superadmin: boolean } }[];
    const has = new Set(rows.filter((r) => r.action === "export").map((r) => `${r.role_id}:${r.module}`));
    // só os cargos que já existiam antes da 0083 (os criados pelos testes não passaram pela migration)
    const faltando = rows.filter((r) => r.action === "read" && !r.role.is_superadmin && !r.role.name.startsWith("teste-") && !has.has(`${r.role_id}:${r.module}`));
    expect(faltando).toEqual([]);
  });
});
