import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { codigoNovo } from "./totp";

/** Dados criados pelo global-setup desta execução. */
export type Dados = {
  run: string;
  lojaA: string;
  lojaB: string;
  variante: string;
  produto: { id: string; name: string; slug: string };
  cliente: { id: string; email: string; password: string };
  superadmin: { email: string; password: string; totp: string };
  vendedor: { email: string; password: string };
  estoque: { email: string; password: string };
};

export const dados = (): Dados => JSON.parse(readFileSync("tests/e2e/.dados.json", "utf8"));

/** Nada passa da largura da tela (o celular não pode rolar para o lado). */
export async function semRolagemLateral(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sobra, "a página passa da largura da tela").toBeLessThanOrEqual(1);
}

/** A página não mostrou a tela de erro do site. */
export async function semErro(page: Page) {
  await expect(page.getByText(/Algo deu errado|Application error|Unhandled Runtime Error/i)).toHaveCount(0);
}

/** Escolhe a loja do site sem passar pela janela "Onde você está?" (o cookie é o mesmo que a janela grava). */
export async function escolherLoja(page: Page, storeId: string) {
  await page.context().addCookies([
    { name: "loja", value: storeId, url: "http://localhost:3100" },
    // aviso de cookies já respondido ("Recusar"): a faixa não cobre os botões no celular
    { name: "intell_cookies", value: "rejected", url: "http://localhost:3100" },
  ]);
}

/** Entra no painel com e-mail e senha (e o código de 6 números, para quem tem a verificação em duas etapas). */
export async function entrarNoPainel(page: Page, email: string, password: string, totpSecret?: string) {
  await page.goto("/admin/entrar");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="password"]').press("Enter");
  await page.waitForURL((u) => !u.pathname.startsWith("/admin/entrar"), { timeout: 30_000 });
  if (totpSecret) {
    await page.waitForURL(/\/admin\/seguranca\?verificar=1/);
    await page.getByLabel("Código de 6 números").fill(await codigoNovo(totpSecret));
    await page.getByRole("button", { name: "Confirmar" }).click();
    await page.waitForURL((u) => u.pathname === "/admin");
  }
  // nenhuma tela do painel pode ficar presa pedindo a verificação em duas etapas
  await expect(page).not.toHaveURL(/\/admin\/seguranca/);
}

/** Entra no site como cliente. */
export async function entrarNoSite(page: Page, email: string, password: string, next = "/") {
  await page.goto(`/entrar?next=${encodeURIComponent(next)}`);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/entrar"), { timeout: 30_000 });
}
