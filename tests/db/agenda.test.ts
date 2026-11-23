import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, limparEquipe, novaEquipe, novaLoja, novoCliente, visitante, type Cliente } from "./helpers";

/*
 * Agenda (0057). Banco só de testes. Lojas A e B.
 * Coordenador: cargo de teste com agenda/read+write, só na A. Instalador: cargo SEM a área agenda, na A
 * (vê só o que foi escalado). Cliente comum: não vê nada.
 */

let A: string, B: string;
let coord: Cliente, inst: Cliente, cli: Cliente;
let cargoCoord: string, cargoInst: string;
let ap1: string, ap2: string;
const amanha10h = () => {
  const d = new Date(Date.now() + 24 * 3600_000);
  const dia = d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }); // AAAA-MM-DD em Brasília
  return new Date(`${dia}T10:00:00-03:00`);
};
const cargo = async (nome: string, perms: [string, string][]) => {
  const { data, error } = await db.from("roles").insert({ name: `${RUN} ${nome}`, is_superadmin: false }).select("id").single();
  if (error) throw error;
  if (perms.length) {
    const r = await db.from("role_permissions").insert(perms.map(([module, action]) => ({ role_id: data.id, module, action })));
    if (r.error) throw r.error;
  }
  return data.id as string;
};
type Nome = Parameters<typeof novaEquipe>[0];

beforeAll(async () => {
  A = await novaLoja("agenda-a", { online: true });
  B = await novaLoja("agenda-b", { online: true });
  cargoCoord = await cargo("Coord", [["agenda", "read"], ["agenda", "write"]]);
  cargoInst = await cargo("Instalador", []);
  coord = await novaEquipe(`${RUN} Coord` as Nome, [A]);
  inst = await novaEquipe(`${RUN} Instalador` as Nome, [A]);
  cli = await novoCliente();
});

afterAll(async () => {
  const { data } = await db.from("appointments").select("id").in("store_id", [A, B]);
  const ids = (data ?? []).map((x) => x.id);
  if (ids.length) await db.from("staff_notifications").delete().in("url", ids.map((i) => `/admin/agenda/${i}`));
  await db.from("staff_notifications").delete().eq("topic", "agenda").contains("user_ids", [inst.id]);
  await db.from("appointments").delete().in("store_id", [A, B]);
  await limparEquipe();
  await db.from("role_permissions").delete().in("role_id", [cargoCoord, cargoInst]);
  await db.from("roles").delete().in("id", [cargoCoord, cargoInst]);
  await limpar();
});

describe("agenda: criar e escalar", () => {
  it("coordenador da loja A cria compromisso na A e escala o instalador (que recebe aviso)", async () => {
    const ini = amanha10h();
    const { data, error } = await coord.client
      .from("appointments")
      .insert({ kind: "instalacao", store_id: A, title: "Instalação teste", city: "Teste", starts_at: ini.toISOString(), ends_at: new Date(+ini + 3 * 3600_000).toISOString() })
      .select("id")
      .single();
    expect(error).toBeNull();
    ap1 = data!.id;
    const e = await coord.client.from("appointment_staff").insert({ appointment_id: ap1, user_id: inst.id });
    expect(e.error).toBeNull();
    const { data: n } = await db.from("staff_notifications").select("topic, title, user_ids").eq("url", `/admin/agenda/${ap1}`);
    expect(n).toHaveLength(1);
    expect(n?.[0]).toMatchObject({ topic: "agenda", title: "📅 Novo compromisso", user_ids: [inst.id] });
  });

  it("coordenador da A não cria compromisso na loja B", async () => {
    const ini = amanha10h();
    const { error } = await coord.client
      .from("appointments")
      .insert({ kind: "visita", store_id: B, title: "Na B", starts_at: ini.toISOString(), ends_at: new Date(+ini + 3600_000).toISOString() });
    expect(error).not.toBeNull();
  });

  it("recusa compromisso que termina antes de começar", async () => {
    const ini = amanha10h();
    const { error } = await coord.client
      .from("appointments")
      .insert({ kind: "visita", store_id: A, title: "Errado", starts_at: ini.toISOString(), ends_at: new Date(+ini - 3600_000).toISOString() });
    expect(error).not.toBeNull();
  });
});

describe("agenda: quem vê e quem altera", () => {
  it("instalador vê só o compromisso em que foi escalado", async () => {
    const ini = amanha10h();
    const { data } = await coord.client
      .from("appointments")
      .insert({ kind: "visita", store_id: A, title: "Sem o instalador", starts_at: new Date(+ini + 4 * 3600_000).toISOString(), ends_at: new Date(+ini + 5 * 3600_000).toISOString() })
      .select("id")
      .single();
    ap2 = data!.id;
    const { data: vistos } = await inst.client.from("appointments").select("id").in("id", [ap1, ap2]);
    expect((vistos ?? []).map((x) => x.id)).toEqual([ap1]);
  });

  it("instalador muda o status (concluído marca a hora), mas não a data", async () => {
    const ok = await inst.client.from("appointments").update({ status: "concluido" }).eq("id", ap1).select("status, completed_at");
    expect(ok.error).toBeNull();
    expect(ok.data?.[0].status).toBe("concluido");
    expect(ok.data?.[0].completed_at).toBeTruthy();
    const no = await inst.client.from("appointments").update({ starts_at: new Date().toISOString() }).eq("id", ap1);
    expect(no.error).not.toBeNull();
    await db.from("appointments").update({ status: "agendado", completed_at: null }).eq("id", ap1);
  });

  it("cliente e visitante não veem a agenda", async () => {
    expect(((await cli.client.from("appointments").select("id").in("id", [ap1, ap2])).data ?? []).length).toBe(0);
    expect(((await visitante().from("appointments").select("id").in("id", [ap1, ap2])).data ?? []).length).toBe(0);
  });
});

describe("agenda: remarcar, cancelar e lembrete", () => {
  it("remarcar conta +1 e avisa a equipe escalada", async () => {
    const ini = new Date(+amanha10h() + 3600_000);
    const { data, error } = await coord.client
      .from("appointments")
      .update({ starts_at: ini.toISOString(), ends_at: new Date(+ini + 3 * 3600_000).toISOString() })
      .eq("id", ap1)
      .select("rescheduled_count");
    expect(error).toBeNull();
    expect(data?.[0].rescheduled_count).toBe(1);
    const { data: n } = await db.from("staff_notifications").select("title").eq("url", `/admin/agenda/${ap1}`).eq("title", "📅 Remarcado");
    expect(n).toHaveLength(1);
  });

  it("lembrete da véspera: um aviso para o instalador com os compromissos de amanhã", async () => {
    const antes = (await db.from("staff_notifications").select("id").eq("topic", "agenda").like("title", "📅 Amanhã%").contains("user_ids", [inst.id])).data?.length ?? 0;
    const { error } = await db.rpc("appointments_reminder");
    expect(error).toBeNull();
    const { data } = await db.from("staff_notifications").select("title, body").eq("topic", "agenda").like("title", "📅 Amanhã%").contains("user_ids", [inst.id]);
    expect((data ?? []).length).toBe(antes + 1);
    expect(data?.at(-1)?.body).toContain("Instalação teste");
  });

  it("cancelar avisa a equipe escalada", async () => {
    const { error } = await coord.client.from("appointments").update({ status: "cancelado" }).eq("id", ap1);
    expect(error).toBeNull();
    const { data: n } = await db.from("staff_notifications").select("title").eq("url", `/admin/agenda/${ap1}`).eq("title", "📅 Cancelado");
    expect(n).toHaveLength(1);
  });
});
