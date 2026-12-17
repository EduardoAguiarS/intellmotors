import { expect, test } from "@playwright/test";
import { db } from "../db/helpers";
import { dados, entrarNoPainel, entrarNoSite, escolherLoja, semErro, semRolagemLateral } from "./dados";

// Site (docs/CENARIOS.md S1, S2, S3, S5, C1, C3, C7, L1), no computador e no celular.

test("home, busca e página do produto", async ({ page }) => {
  const d = dados();
  await escolherLoja(page, d.lojaA);
  await page.goto("/");
  await semErro(page);
  await semRolagemLateral(page);

  await page.goto(`/catalogo?q=${encodeURIComponent(d.run)}`);
  const card = page.getByRole("link", { name: new RegExp(d.produto.name) }).first();
  await expect(card).toBeVisible();
  await semRolagemLateral(page);

  await card.click();
  await page.waitForURL(`**/produto/${d.produto.slug}**`);
  await expect(page.getByRole("heading", { name: d.produto.name })).toBeVisible();
  await expect(page.getByRole("button", { name: "Adicionar à sacola" })).toBeVisible();
  await expect(page.getByText("R$ 100,00").first()).toBeVisible();
  await semRolagemLateral(page);
});

test("checkout sem login pede para entrar", async ({ page }) => {
  const d = dados();
  await escolherLoja(page, d.lojaA);
  await page.goto("/checkout");
  await page.waitForURL(/\/entrar/);
  await expect(page.locator('input[name="email"]')).toBeVisible();
});

test("compra com retirada e Combinar com o vendedor", async ({ page }) => {
  const d = dados();
  await escolherLoja(page, d.lojaA);
  await entrarNoSite(page, d.cliente.email, d.cliente.password);

  await page.goto(`/produto/${d.produto.slug}`);
  await page.getByRole("button", { name: "Comprar agora" }).click();
  await page.waitForURL("**/carrinho");
  await expect(page.getByText(d.produto.name).first()).toBeVisible();
  await semRolagemLateral(page);

  await page.goto("/checkout");
  await page.getByText("Retirar na loja", { exact: true }).click();
  await page.getByText("Combinar com o vendedor", { exact: true }).click();
  await semRolagemLateral(page);
  await page.getByRole("button", { name: "Reservar pedido" }).click();
  await page.waitForURL(/\/pedido\//, { timeout: 30_000 });
  await semErro(page);

  const id = new URL(page.url()).pathname.split("/").pop()!;
  const { data: pedido } = await db.from("orders").select("store_id, payment_method, delivery, user_id").eq("id", id).single();
  expect(pedido).toMatchObject({ store_id: d.lojaA, payment_method: "seller_direct", delivery: "pickup", user_id: d.cliente.id });
});

test("o pedido do site aparece para o vendedor da loja", async ({ page }) => {
  const d = dados();
  const { data: pedido } = await db
    .from("orders")
    .select("id, number")
    .eq("user_id", d.cliente.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  test.skip(!pedido, "roda depois da compra");
  await entrarNoPainel(page, d.vendedor.email, d.vendedor.password);
  await page.context().addCookies([{ name: "painel_area", value: "mobilidade", url: "http://localhost:3100" }]);
  await page.goto("/admin/pedidos");
  // o painel tem a lista de celular e a tabela de computador; vale a que está na tela
  const linha = page.locator(`a[href="/admin/pedidos/${pedido!.id}"]:visible`).first();
  await expect(linha).toContainText(String(pedido!.number));
  await linha.click();
  await page.waitForURL(`**/admin/pedidos/${pedido!.id}`);
  await expect(page.getByText(d.produto.name).first()).toBeVisible();
  await semErro(page);
  await semRolagemLateral(page);
});
