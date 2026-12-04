import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * E2E: отдельная тестовая база test-results/e2e.db (local.db не трогаем).
 * Перед каждым прогоном база пересоздаётся и заполняется банком (tests/e2e/support/prepare-db.ts).
 * ИИ — мок-сервер внутри тестов (127.0.0.1:4399). Почта не подключена: письма не уходят.
 */
const PORT = 3100;
const AI_PORT = 4399;
const DB_FILE = path.resolve("test-results", "e2e.db");
process.env.E2E_DB_URL = `file:${DB_FILE}`;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  // Один воркер: все сценарии делят одну тестовую базу
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  reporter: [["list"]],
  outputDir: "test-results/artifacts",
  globalSetup: "./tests/e2e/support/global-setup.ts",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    screenshot: "off",
    locale: "ru-RU",
  },
  webServer: {
    command: `npx tsx tests/e2e/support/prepare-db.ts && npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/school`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: `file:${DB_FILE}`,
      AI_API_KEY: "e2e-key",
      AI_MODEL: "e2e-mock",
      AI_BASE_URL: `http://127.0.0.1:${AI_PORT}/v1`,
      ADMIN_TOKEN: "e2e-admin-token-0123456789abcdef",
      CRON_SECRET: "e2e-cron-secret-0123456789abcdef",
      APP_URL: `http://127.0.0.1:${PORT}`,
      // Оплата переводом: номер и каталог чеков только для e2e (чеки — в test-results, в git не попадают)
      KASPI_PHONE: "+77011234567",
      RECEIPTS_DIR: "test-results/e2e-receipts",
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
