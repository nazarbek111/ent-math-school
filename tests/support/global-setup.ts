import { execSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { SCHEMA_TEMPLATE } from "./schema-template";

/** Один раз на прогон: схема из src/lib/db/schema.ts → шаблон. Тесты копируют его. */
export default function setup() {
  mkdirSync(path.dirname(SCHEMA_TEMPLATE), { recursive: true });
  for (const f of [SCHEMA_TEMPLATE, `${SCHEMA_TEMPLATE}-journal`]) rmSync(f, { force: true });
  execSync("npx drizzle-kit push --force", {
    stdio: "pipe",
    cwd: path.resolve(import.meta.dirname, "..", ".."),
    env: { ...process.env, DATABASE_URL: `file:${SCHEMA_TEMPLATE}` },
  });
}
