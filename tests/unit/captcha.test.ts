import { afterEach, describe, expect, it, vi } from "vitest";

/* captcha.ts lê a chave do site ao carregar: cada caso carrega o módulo de novo com a variável certa */
async function load(siteKey: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", siteKey);
  return import("@/lib/captcha");
}

afterEach(() => vi.unstubAllEnvs());

describe("proteção contra robôs (Turnstile)", () => {
  it("lê a prova do formulário e trata vazio como sem prova", async () => {
    const { captchaFrom } = await load("");
    const fd = new FormData();
    expect(captchaFrom(fd)).toBeUndefined();
    fd.set("captcha", "   ");
    expect(captchaFrom(fd)).toBeUndefined();
    fd.set("captcha", "abc.123");
    expect(captchaFrom(fd)).toBe("abc.123");
  });

  it("desligada (sem chave): nunca barra por falta de prova", async () => {
    const { captchaMissing } = await load("");
    expect(captchaMissing(undefined)).toBe(false);
  });

  it("ligada: barra quem chega sem prova e deixa passar quem tem", async () => {
    const { captchaMissing } = await load("0x4AAAAAAA-teste");
    expect(captchaMissing(undefined)).toBe(true);
    expect(captchaMissing("abc")).toBe(false);
  });

  it("reconhece o erro de prova do Supabase", async () => {
    const { isCaptchaError } = await load("");
    expect(isCaptchaError({ message: "captcha verification process failed" })).toBe(true);
    expect(isCaptchaError({ message: "Invalid login credentials" })).toBe(false);
    expect(isCaptchaError(null)).toBe(false);
  });
});
