import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    // Схема собирается один раз (шаблон), тесты копируют его — см. tests/support/schema-template.ts
    globalSetup: ["tests/support/global-setup.ts"],
  },
});
