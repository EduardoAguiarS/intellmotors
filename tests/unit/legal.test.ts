import { describe, expect, it } from "vitest";
import { LEGAL, legalMarkdown, legalPage, legalVersion, legalVersionFromFiles, type LegalSlug } from "@/lib/legal";
import { LEGAL_VERSION } from "@/lib/legal-version";

// Textos legais (docs/legal/, ROADMAP F1): as páginas do site leem estes arquivos.

const slugs = Object.keys(LEGAL) as LegalSlug[];

describe("textos legais", () => {
  it.each(slugs)("%s: arquivo existe, tem título e linha de versão", async (slug) => {
    const md = await legalMarkdown(slug);
    expect(md).toMatch(/^# .+/);
    expect(legalVersion(md).text).toMatch(/^Vers[aã]o \d+/);
  });

  it.each(slugs)("%s: vira HTML sem o título e sem a linha de versão", async (slug) => {
    const { html } = await legalPage(slug);
    expect(html).toContain("<h2");
    expect(html).not.toMatch(/Vers[aã]o \d+ \(/);
  });

  it("rascunho é reconhecido pela linha de versão", () => {
    expect(legalVersion("> **Versão 0 (rascunho) · data**").draft).toBe(true);
    expect(legalVersion("> **Versão 1 · 10/01/2027**").draft).toBe(false);
  });
});

describe("versão vigente dos textos legais", () => {
  it("LEGAL_VERSION (src/lib/legal-version.ts) bate com o topo de docs/legal/termos.md e privacidade.md", async () => {
    expect(await legalVersionFromFiles()).toBe(LEGAL_VERSION);
  });
});
