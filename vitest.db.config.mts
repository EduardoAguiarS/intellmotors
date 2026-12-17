import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import { fileURLToPath } from "node:url";

// Testes de REGRAS DO BANCO (docs/ROADMAP.md, item G): tests/db.
// Rodam num banco SÓ de testes (variáveis SUPABASE_TEST_* do .env.test.local, ou da pipeline no GitHub).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/db/**/*.test.ts"],
    setupFiles: ["tests/db/setup.ts"], // liga o pagamento online (0080) antes de cada arquivo
    environment: "node",
    env: loadEnv("test", process.cwd(), "SUPABASE_TEST_"),
    fileParallelism: false, // um arquivo por vez: os testes mexem no mesmo banco
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
