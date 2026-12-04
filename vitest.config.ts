import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // drizzle-kit push поднимает временную базу в каждом DB-тесте; под параллельной нагрузкой он занимает секунды,
  // поэтому лимиты по умолчанию (5 с на тест, 10 с на хук) ложно срабатывали.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 60_000 },
});
