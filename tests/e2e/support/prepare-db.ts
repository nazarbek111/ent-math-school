/**
 * Пересоздаёт тестовую базу: схема + банк из content/. Запускается перед next start в e2e.
 * Отказывается работать с local.db — рабочая база не должна попасть в тесты.
 */
import { execSync } from "node:child_process";
import { existsSync, rmSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..", "..");
const file = path.resolve(root, "test-results", "e2e.db");
if (path.basename(file) !== "e2e.db" || file.endsWith("local.db")) throw new Error("prepare-db: неверный путь тестовой базы");

mkdirSync(path.dirname(file), { recursive: true });
for (const f of [file, `${file}-journal`, `${file}-wal`, `${file}-shm`]) if (existsSync(f)) rmSync(f);

const env = { ...process.env, DATABASE_URL: `file:${file}` };
execSync("npx drizzle-kit push --force", { cwd: root, env, stdio: "inherit" });
execSync("npx tsx scripts/seed.ts", { cwd: root, env, stdio: "inherit" });
console.log(`[e2e] тестовая база готова: ${file}`);
