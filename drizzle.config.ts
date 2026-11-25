import { defineConfig } from "drizzle-kit";

// Подхватываем .env, если он есть (Node 20.12+)
try {
  process.loadEnvFile();
} catch {}

const url = process.env.DATABASE_URL ?? "file:local.db";

// Локально — файл SQLite, в проде — Turso (libSQL)
export default url.startsWith("file:")
  ? defineConfig({ schema: "./src/lib/db/schema.ts", dialect: "sqlite", dbCredentials: { url } })
  : defineConfig({
      schema: "./src/lib/db/schema.ts",
      dialect: "turso",
      dbCredentials: { url, authToken: process.env.DATABASE_AUTH_TOKEN },
    });
