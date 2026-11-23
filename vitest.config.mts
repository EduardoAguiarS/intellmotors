import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Testes automáticos (docs/ROADMAP.md, item G). Funções do código: tests/unit (sem banco).
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
