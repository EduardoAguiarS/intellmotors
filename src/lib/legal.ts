import { readFile } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";

/*
 * Textos legais do site (LGPD e consumo · ROADMAP F1). A fonte é docs/legal/*.md: o mesmo texto que o jurídico revisa
 * é o que aparece no site. Só servidor. A pasta vai junto na publicação (next.config.ts, outputFileTracingIncludes).
 */

export const LEGAL = {
  privacidade: { file: "privacidade.md", title: "Política de privacidade", path: "/privacidade" },
  termos: { file: "termos.md", title: "Termos de uso e de venda", path: "/termos" },
  trocas: { file: "trocas-e-devolucoes.md", title: "Trocas e devoluções", path: "/trocas-e-devolucoes" },
  garantia: { file: "garantia.md", title: "Garantia", path: "/garantia" },
} as const;

export type LegalSlug = keyof typeof LEGAL;

/** Texto em markdown (como está no arquivo). */
export async function legalMarkdown(slug: LegalSlug) {
  return readFile(path.join(process.cwd(), "docs", "legal", LEGAL[slug].file), "utf8");
}

/** Versão e data do bloco do topo ("> **Versão 0 (rascunho) · …**"). */
export function legalVersion(md: string) {
  const line = md.split("\n").find((l) => /^>\s*\*\*Vers[aã]o/i.test(l)) ?? "";
  const text = line.replace(/^>\s*/, "").replace(/\*\*/g, "").trim();
  return { text, draft: /rascunho/i.test(text) };
}

/** "T<n>-P<n>": versões dos Termos e da Política lidas dos arquivos (o teste compara com LEGAL_VERSION). */
export async function legalVersionFromFiles() {
  const n = async (s: LegalSlug) => legalVersion(await legalMarkdown(s)).text.match(/Vers[aã]o (\d+)/)?.[1] ?? "?";
  return `T${await n("termos")}-P${await n("privacidade")}`;
}

/** Página pronta para mostrar: título, aviso de versão e o corpo em HTML (sem o título e sem o bloco de versão). */
export async function legalPage(slug: LegalSlug) {
  const md = await legalMarkdown(slug);
  const version = legalVersion(md);
  const body = md
    .replace(/^# .*\n/, "") // o título vem do LEGAL
    .replace(/^>\s*\*\*Vers[aã]o.*\n/m, ""); // a versão aparece no topo da página
  const html = marked.parse(body, { async: false }) as string;
  return { title: LEGAL[slug].title, version, html };
}
