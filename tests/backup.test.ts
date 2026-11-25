import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const dir = mkdtempSync(path.join(tmpdir(), "ent-backup-"));
const dbA = path.join(dir, "a.db");
const dbC = path.join(dir, "c.db");
const backups = path.join(dir, "backups");

/** Скрипты запускаются как в контейнере: sh + sqlite3 CLI. */
const run = (script: string, args: string[], env: Record<string, string> = {}) =>
  execFileSync("sh", [path.join(ROOT, "scripts", script), ...args], { env: { ...process.env, ...env }, encoding: "utf8", stdio: "pipe" });

describe("резервная копия и восстановление", () => {
  it("копия содержит данные, восстанавливается в другой файл и совпадает", async () => {
    // Настоящая схема приложения и одна запись
    execSync("npx drizzle-kit push --force", { cwd: ROOT, stdio: "pipe", env: { ...process.env, DATABASE_URL: `file:${dbA}` } });
    const a = createClient({ url: `file:${dbA}` });
    await a.execute({ sql: "INSERT INTO users (id, created_at, name, role) VALUES ('x1', 1, 'Тест', 'student')", args: [] });
    a.close();

    const out = run("backup.sh", [], { DB_PATH: dbA, BACKUP_DIR: backups });
    expect(out).toContain("резервная копия");
    const files = readdirSync(backups).filter((f) => f.endsWith(".db.gz"));
    expect(files).toHaveLength(1);

    run("restore.sh", [path.join(backups, files[0]!)], { DB_PATH: dbC });
    const c = createClient({ url: `file:${dbC}` });
    const r = await c.execute("SELECT name FROM users WHERE id = 'x1'");
    c.close();
    expect(r.rows[0]?.name).toBe("Тест");
  });

  it("повреждённая копия не принимается, база не меняется", async () => {
    const bad = path.join(dir, "bad.db");
    writeFileSync(bad, "это не база");
    const gz = path.join(dir, "bad.db.gz");
    execSync(`gzip -c "${bad}" > "${gz}"`);
    const before = existsSync(dbC) ? (await createClient({ url: `file:${dbC}` }).execute("SELECT count(*) AS n FROM users")).rows[0]?.n : null;
    expect(() => run("restore.sh", [gz], { DB_PATH: dbC })).toThrow();
    const after = (await createClient({ url: `file:${dbC}` }).execute("SELECT count(*) AS n FROM users")).rows[0]?.n;
    expect(after).toBe(before);
  });

  it("ротация: копии старше 14 дней удаляются, свежие остаются", () => {
    const old = path.join(backups, "app-19700101-000000.db.gz");
    writeFileSync(old, "старое");
    const past = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
    utimesSync(old, past, past);
    run("backup.sh", [], { DB_PATH: dbA, BACKUP_DIR: backups });
    expect(existsSync(old)).toBe(false);
    expect(readdirSync(backups).filter((f) => f.endsWith(".db.gz")).length).toBeGreaterThanOrEqual(1);
  });
});
