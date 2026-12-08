import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, limparEquipe, novaEquipe, novaLoja, type Cliente } from "./helpers";

/*
 * Agenda: responsável e cobrança de atraso (0073). Banco só de testes.
 * Compromisso que terminou há 2 horas, com responsável: gera um aviso só (não repete), e não muda o status.
 */

let loja: string, resp: Cliente, ap = "";
const avisos = async (title: string) =>
  (await db.from("staff_notifications").select("id, user_ids").eq("url", `/admin/agenda/${ap}`).eq("title", title)).data ?? [];

beforeAll(async () => {
  loja = await novaLoja("atraso");
  resp = await novaEquipe("Vendedor", [loja]);
  const fim = new Date(Date.now() - 2 * 3600_000);
  const { data } = await db
    .from("appointments")
    .insert({
      kind: "instalacao",
      store_id: loja,
      title: `${RUN} instalação atrasada`,
      starts_at: new Date(fim.getTime() - 3600_000).toISOString(),
      ends_at: fim.toISOString(),
      responsible_id: resp.id,
    })
    .select("id")
    .single()
    .throwOnError();
  ap = (data as { id: string }).id;
});

afterAll(async () => {
  if (ap) {
    await db.from("staff_notifications").delete().eq("url", `/admin/agenda/${ap}`);
    await db.from("appointments").delete().eq("id", ap);
  }
  await limparEquipe();
  await limpar();
});

describe("agenda: responsável e atraso", () => {
  it("o responsável recebe aviso ao ser definido", async () => {
    const a = await avisos("📅 Você é o responsável");
    expect(a.length).toBe(1);
    expect(a[0].user_ids).toContain(resp.id);
  });

  it("passou do horário: um aviso para o responsável, sem mudar o status", async () => {
    await db.rpc("appointments_overdue_check");
    const a = await avisos("⏰ Atualize o compromisso");
    expect(a.length).toBe(1);
    expect(a[0].user_ids).toContain(resp.id);
    const { data } = await db.from("appointments").select("status, overdue_notified_at").eq("id", ap).single();
    expect(data?.status).toBe("agendado");
    expect(data?.overdue_notified_at).not.toBeNull();
  });

  it("não repete o aviso na rodada seguinte", async () => {
    await db.rpc("appointments_overdue_check");
    expect((await avisos("⏰ Atualize o compromisso")).length).toBe(1);
  });
});
