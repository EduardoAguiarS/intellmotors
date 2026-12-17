import { expect, test, type Page } from "@playwright/test";
import { db } from "../db/helpers";
import { dados, entrarNoPainel, semErro, semRolagemLateral } from "./dados";

// Painel (docs/CENARIOS.md P1, P2, M5, L2), no computador e no celular.

const area = (page: Page, a: "mobilidade" | "solar" | "geral") =>
  page.context().addCookies([{ name: "painel_area", value: a, url: "http://localhost:3100" }]);

/** Telas que não estão no menu (abrem por botões): cadastros novos e subtelas de Configurações. */
const FORA_DO_MENU: [string, "mobilidade" | "solar" | "geral"][] = [
  ["/admin/pedidos/novo", "mobilidade"],
  ["/admin/produtos/novo", "mobilidade"],
  ["/admin/produtos/revisar", "mobilidade"],
  ["/admin/solar/novo", "solar"],
  ["/admin/agenda/novo", "solar"],
  ["/admin/config/pagamentos", "geral"],
  ["/admin/config/menu", "geral"],
];

/** Endereços do menu do painel na área atual (sem sair). */
async function menu(page: Page) {
  const hrefs = await page.$$eval("nav a[href^='/admin']", (as) => as.map((a) => a.getAttribute("href") ?? ""));
  return [...new Set(hrefs.map((h) => h.split("#")[0]))].filter((h) => h && !/sair|logout/.test(h));
}

test("Superadmin abre todas as telas do menu nas três áreas", async ({ page }) => {
  test.setTimeout(300_000);
  const d = dados();
  await entrarNoPainel(page, d.superadmin.email, d.superadmin.password);
  for (const a of ["mobilidade", "solar", "geral"] as const) {
    await area(page, a);
    await page.goto("/admin");
    const links = await menu(page);
    expect(links.length, `menu da área ${a}`).toBeGreaterThan(3);
    for (const href of links) {
      const r = await page.goto(href);
      expect(r?.status(), `${a} ${href}`).toBeLessThan(500);
      expect(new URL(page.url()).pathname, `${a} ${href} não pode mandar para o login`).not.toContain("/entrar");
      await semErro(page);
      await semRolagemLateral(page);
    }
  }
  for (const [href, a] of FORA_DO_MENU) {
    await area(page, a);
    const r = await page.goto(href);
    expect(r?.status(), href).toBeLessThan(500);
    await semErro(page);
    await semRolagemLateral(page);
  }
  await area(page, "mobilidade");
});

test("Vendedor vê só o que o cargo permite", async ({ page }) => {
  const d = dados();
  await entrarNoPainel(page, d.vendedor.email, d.vendedor.password);
  await area(page, "geral");
  await page.goto("/admin");
  const links = await menu(page);
  expect(links).not.toContain("/admin/equipe");
  expect(links).not.toContain("/admin/config");
  // endereço digitado à mão: volta para o início do painel
  await page.goto("/admin/equipe");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/config");
  await expect(page).toHaveURL(/\/admin$/);
});

test("Estoque → Transferir move o disponível entre lojas", async ({ page }) => {
  const d = dados();
  const antes = async (loja: string) =>
    (await db.from("store_stock").select("stock").eq("store_id", loja).eq("variant_id", d.variante).maybeSingle()).data?.stock ?? 0;
  const [a0, b0] = [await antes(d.lojaA), await antes(d.lojaB)];

  await entrarNoPainel(page, d.superadmin.email, d.superadmin.password);
  await area(page, "mobilidade");
  await page.goto(`/admin/estoque?transferir=${d.variante}#formulario`);
  const form = page.locator("form").filter({ has: page.locator('select[name="to_store"]') });
  await form.locator('select[name="from_store"]').selectOption(d.lojaA);
  await form.locator('select[name="to_store"]').selectOption(d.lojaB);
  await form.locator('input[name="quantity"]').fill("1");
  await semRolagemLateral(page);
  await form.getByRole("button", { name: "Transferir" }).click();
  await expect.poll(() => antes(d.lojaB)).toBe(b0 + 1);
  expect(await antes(d.lojaA)).toBe(a0 - 1);
});
