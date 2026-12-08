import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, limparEquipe, novaEquipe, visitante, type Cliente } from "./helpers";

/* Alerta de erros (0075): registra, avisa os Superadmins uma vez e não repete o aviso do mesmo erro em 30 min. */

let admin: Cliente;
const msg = `${RUN} falha de teste no checkout`;
const avisos = async () =>
  ((await db.from("staff_notifications").select("id, user_ids, body").eq("topic", "system").like("body", `%${RUN}%`)).data ?? []);

beforeAll(async () => {
  admin = await novaEquipe("Superadmin", "todas");
});

afterAll(async () => {
  await db.from("staff_notifications").delete().eq("topic", "system").like("body", `%${RUN}%`);
  await db.from("app_errors").delete().like("message", `%${RUN}%`);
  await limparEquipe();
  await limpar();
});

describe("alerta de erros", () => {
  it("o primeiro erro registra e avisa os Superadmins", async () => {
    await db.rpc("report_app_error", { p_kind: "action", p_path: "POST /checkout", p_message: msg, p_digest: "" });
    const a = await avisos();
    expect(a.length).toBe(1);
    expect(a[0].user_ids).toContain(admin.id);
  });

  it("o mesmo erro logo depois registra, mas não avisa de novo", async () => {
    await db.rpc("report_app_error", { p_kind: "action", p_path: "POST /checkout", p_message: msg, p_digest: "" });
    expect((await avisos()).length).toBe(1);
    const { data } = await db.from("app_errors").select("notified").like("message", `%${RUN}%`).order("id");
    expect((data ?? []).map((r) => r.notified)).toEqual([true, false]);
  });

  it("visitante não lê os erros", async () => {
    const { data } = await visitante().from("app_errors").select("id").like("message", `%${RUN}%`);
    expect(data ?? []).toEqual([]);
  });
});
