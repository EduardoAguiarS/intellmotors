import { defineConfig, devices } from "@playwright/test";
import { loadEnv } from "vite";

/*
 * Testes de TELA (docs/ROADMAP.md item G passo 5; cenários em docs/CENARIOS.md, marca T).
 * Abrem o site num navegador de verdade, no computador e no celular, contra um banco SÓ de testes:
 * - no Mac: o projeto intellmotors-testes (.env.test.local), com um servidor próprio na porta 3100
 *   (pasta .next-e2e, para não brigar com o `npm run dev` da porta 3000);
 * - no GitHub: o Supabase montado do zero na pipeline, com o site compilado (build + start).
 * Cada execução cria as próprias lojas, produto, cliente e equipe (prefixo "teste-") e apaga tudo no fim.
 */
const DEV_REF = "bhmorbmeiedtaltiabyy";
Object.assign(process.env, { ...loadEnv("test", process.cwd(), "SUPABASE_TEST_"), ...pick(process.env) });
function pick(env: NodeJS.ProcessEnv) {
  return Object.fromEntries(Object.entries(env).filter(([k, v]) => k.startsWith("SUPABASE_TEST_") && v));
}
const url = process.env.SUPABASE_TEST_URL ?? "";
if (!url || !process.env.SUPABASE_TEST_ANON_KEY || !process.env.SUPABASE_TEST_SERVICE_ROLE_KEY)
  throw new Error("Faltam SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY e SUPABASE_TEST_SERVICE_ROLE_KEY (arquivo .env.test.local).");
if (url.includes(DEV_REF)) throw new Error("Os testes de tela NUNCA rodam no banco de desenvolvimento.");

const PORT = 3100;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1, // um teste por vez: todos usam o mesmo banco e os mesmos dados
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
    {
      name: "celular",
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    command: CI ? `npm run build && npx next start -p ${PORT}` : `npx next dev --turbopack -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: CI ? 300_000 : 180_000,
    reuseExistingServer: !CI,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      NEXT_DIST_DIR: CI ? ".next" : ".next-e2e",
      NEXT_PUBLIC_SUPABASE_URL: url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY!,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_TEST_SERVICE_ROLE_KEY!,
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
      MFA_OBRIGATORIA: "on", // como em produção: Superadmin entra com o código de 6 números (lib/mfa.ts)
      NEXT_PUBLIC_GOOGLE_AUTH: "off",
      NEXT_PUBLIC_MP_PUBLIC_KEY: "",
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: "",
      VAPID_PRIVATE_KEY: "",
      PUSH_DISPATCH_SECRET: "",
    },
  },
});
