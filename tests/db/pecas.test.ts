import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RUN, db, limpar, limparEquipe, novaEquipe, novoCliente, visitante, type Cliente } from "./helpers";

/*
 * Peças e composição do kit (0058). Banco só de testes.
 * Categoria oculta (site_visible = false): quem não é da equipe não vê os produtos dela; a equipe vê.
 * kit_items: a equipe monta o kit; o visitante lê a composição do kit do site; o cliente não mexe.
 */

let catOculta: string, catSite: string;
let peca: string, pecaVar: string, kit: string;
let equipe: Cliente, cli: Cliente;

const produto = async (nome: string, categoria: string) => {
  const { data, error } = await db
    .from("products")
    .insert({ name: RUN + " " + nome, slug: RUN + "-" + nome, category_id: categoria, active: true })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
};

beforeAll(async () => {
  const c1 = await db.from("categories").insert({ name: RUN + " Peças", slug: RUN + "-pecas", area: "solar", site_visible: false }).select("id").single();
  if (c1.error) throw c1.error;
  catOculta = c1.data.id;
  const c2 = await db.from("categories").insert({ name: RUN + " Kits", slug: RUN + "-kits", area: "solar" }).select("id").single();
  if (c2.error) throw c2.error;
  catSite = c2.data.id;
  peca = await produto("placa", catOculta);
  kit = await produto("kit", catSite);
  const v = await db.from("product_variants").insert({ product_id: peca, price_cents: 0 }).select("id").single();
  if (v.error) throw v.error;
  pecaVar = v.data.id;
  equipe = await novaEquipe("Superadmin", "todas");
  cli = await novoCliente({ completo: false });
});

afterAll(async () => {
  await db.from("kit_items").delete().eq("kit_id", kit);
  await db.from("product_variants").delete().eq("product_id", peca);
  await db.from("products").delete().in("id", [peca, kit]);
  await db.from("categories").delete().in("id", [catOculta, catSite]);
  await limparEquipe();
  await limpar();
});

describe("peças fora do site", () => {
  it("visitante não vê a peça, a variação nem a categoria oculta", async () => {
    const v = visitante();
    expect((await v.from("products").select("id").eq("id", peca)).data).toEqual([]);
    expect((await v.from("product_variants").select("id").eq("id", pecaVar)).data).toEqual([]);
    expect((await v.from("categories").select("id").eq("id", catOculta)).data).toEqual([]);
  });

  it("cliente logado também não vê a peça", async () => {
    expect((await cli.client.from("products").select("id").eq("id", peca)).data).toEqual([]);
  });

  it("o kit (categoria do site) continua visível para o visitante", async () => {
    expect((await visitante().from("products").select("id").eq("id", kit)).data).toHaveLength(1);
  });

  it("a equipe vê a peça e a categoria oculta", async () => {
    expect((await equipe.client.from("products").select("id").eq("id", peca)).data).toHaveLength(1);
    expect((await equipe.client.from("categories").select("id").eq("id", catOculta)).data).toHaveLength(1);
  });
});

describe("composição do kit", () => {
  it("a equipe monta o kit com a peça", async () => {
    const { error } = await equipe.client.from("kit_items").insert({ kit_id: kit, part_id: peca, quantity: 4, unit: "un" });
    expect(error).toBeNull();
  });

  it("o visitante lê a composição do kit do site", async () => {
    const { data } = await visitante().from("kit_items").select("part_id, quantity").eq("kit_id", kit);
    expect(data).toHaveLength(1);
    expect(Number(data?.[0].quantity)).toBe(4);
  });

  it("o cliente não consegue mexer na composição", async () => {
    const { error } = await cli.client.from("kit_items").insert({ kit_id: kit, part_id: peca, quantity: 1, unit: "un" });
    expect(error).not.toBeNull();
  });

  it("o banco recusa quantidade zero e kit dentro dele mesmo", async () => {
    expect((await db.from("kit_items").upsert({ kit_id: kit, part_id: peca, quantity: 0, unit: "un" })).error).not.toBeNull();
    expect((await db.from("kit_items").insert({ kit_id: kit, part_id: kit, quantity: 1, unit: "un" })).error).not.toBeNull();
  });

  it("não deixa apagar uma peça que está em um kit", async () => {
    const { error } = await db.from("products").delete().eq("id", peca);
    expect(error).not.toBeNull();
  });
});
