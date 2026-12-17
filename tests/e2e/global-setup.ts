import { writeFileSync, rmSync } from "node:fs";
import { LEGAL_VERSION } from "../../src/lib/legal-version";
import { codigoNovo } from "./totp";
import { RUN, db, limpar, limparEquipe, movimentar, novaEquipe, novaLoja, novaVariacaoAtiva, novoCliente } from "../db/helpers";

/*
 * Prepara os dados dos testes de tela (banco SÓ de testes; playwright.config.ts confere) e devolve a limpeza,
 * que o Playwright roda no fim. Os testes leem os dados de tests/e2e/.dados.json (fora do git).
 */
export const DADOS = "tests/e2e/.dados.json";

export default async function globalSetup() {
  // loja A: vende pelo site, retirada, 5 unidades do produto; loja B: só recebe transferência
  const lojaA = await novaLoja("e2e-a", { online: true, pickup: true });
  const lojaB = await novaLoja("e2e-b", { online: true, pickup: true });
  const variante = await novaVariacaoAtiva();
  const { data: v } = await db.from("product_variants").select("product:products(id, name, slug)").eq("id", variante).single().throwOnError();
  const produto = (v as unknown as { product: { id: string; name: string; slug: string } }).product;
  const nome = `${RUN} Patinete E2E`;
  const { data: cat } = await db
    .from("categories")
    .insert({ name: `${RUN} categoria`, slug: `${RUN}-categoria`, area: "mobilidade", active: true, site_visible: true })
    .select("id")
    .single()
    .throwOnError();
  await db
    .from("products")
    .update({ name: nome, description: "Produto dos testes de tela.", category_id: cat!.id })
    .eq("id", produto.id)
    .throwOnError();
  const erro = await movimentar(variante, lojaA, 5, "entry");
  if (erro) throw erro;

  // pagamento online desligado: a compra de teste usa "Combinar com o vendedor" (sem Mercado Pago)
  await db.from("store_settings").upsert({ id: 1, online_pix_enabled: false, online_card_enabled: false }).throwOnError();

  const cliente = await novoCliente({ completo: true });
  await db.from("profiles").update({ legal_version: LEGAL_VERSION, legal_accepted_at: new Date().toISOString() }).eq("id", cliente.id).throwOnError();
  const superadmin = await novaEquipe("Superadmin", "todas");
  // verificação em duas etapas: obrigatória para o Superadmin (lib/mfa.ts); ativa aqui, como no aplicativo autenticador
  const { data: fator, error: fe } = await superadmin.client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Testes de tela" });
  if (fe || !fator) throw fe ?? new Error("Não ativou a verificação em duas etapas");
  const { error: ve } = await superadmin.client.auth.mfa.challengeAndVerify({ factorId: fator.id, code: await codigoNovo(fator.totp.secret) });
  if (ve) throw ve;
  const vendedor = await novaEquipe("Vendedor", [lojaA]);
  const estoque = await novaEquipe("Estoque", [lojaA, lojaB]);

  writeFileSync(
    DADOS,
    JSON.stringify(
      {
        run: RUN,
        lojaA,
        lojaB,
        variante,
        produto: { ...produto, name: nome },
        cliente: { id: cliente.id, email: cliente.email, password: cliente.password },
        superadmin: { email: superadmin.email, password: superadmin.password, totp: fator.totp.secret },
        vendedor: { email: vendedor.email, password: vendedor.password },
        estoque: { email: estoque.email, password: estoque.password },
      },
      null,
      2,
    ),
  );

  return async () => {
    await limparEquipe();
    await limpar();
    await db.from("categories").delete().eq("id", cat!.id);
    rmSync(DADOS, { force: true });
  };
}
