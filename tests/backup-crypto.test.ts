import { createClient } from "@libsql/client";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const PASS = "backup-test-passphrase-0123456789";

/** Запуск скрипта с окружением; код выхода и вывод — без исключения, чтобы проверять отказы. */
function sh(script: string, args: string[], env: Record<string, string>) {
  const r = spawnSync("/bin/sh", [path.join(ROOT, "scripts", script), ...args], {
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
}

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-bk-"));
  const db = path.join(dir, "app.db");
  execFileSync("sqlite3", [db, "create table t(x); insert into t values(7);"]);
  return { dir, db, backups: path.join(dir, "backups") };
}

async function readX(file: string): Promise<number> {
  const c = createClient({ url: `file:${file}` });
  const r = await c.execute("SELECT x FROM t");
  c.close();
  return Number(r.rows[0]?.x);
}

describe("шифрование копии и проверка восстановления", () => {
  it("копия шифруется, проверяется и восстанавливается только с верным паролем", async () => {
    const { dir, db, backups } = setup();
    const made = sh("backup.sh", [], { DB_PATH: db, BACKUP_DIR: backups, BACKUP_PASSPHRASE: PASS });
    expect(made.code).toBe(0);
    const files = readdirSync(backups);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^app-\d{8}-\d{6}\.db\.gz\.enc$/);
    // На диске нет открытого содержимого: в зашифрованном файле не видно имени таблицы
    expect(readFileSync(path.join(backups, files[0]!)).includes(Buffer.from("create table"))).toBe(false);

    const enc = path.join(backups, files[0]!);
    expect(sh("backup-verify.sh", [enc], { BACKUP_PASSPHRASE: PASS }).code).toBe(0);
    expect(sh("backup-verify.sh", [enc], { BACKUP_PASSPHRASE: "не тот пароль, совсем другой" }).code).toBe(1);
    expect(sh("backup-verify.sh", [enc], {}).code).toBe(1); // без пароля не открываем

    const target = path.join(dir, "restored.db");
    expect(sh("restore.sh", [enc], { DB_PATH: target, BACKUP_PASSPHRASE: PASS }).code).toBe(0);
    expect(await readX(target)).toBe(7);
  });

  it("без пароля копия не шифруется (это ок локально), но за пределы сервера не уходит", () => {
    const { db, backups } = setup();
    const r = sh("backup.sh", [], { DB_PATH: db, BACKUP_DIR: backups, S3_BUCKET: "ent-backups" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("BACKUP_PASSPHRASE");
    expect(existsSync(backups) ? readdirSync(backups).filter((f) => f.endsWith(".gz") || f.endsWith(".enc")) : []).toEqual([]);
  });
});

describe("отправка за пределы сервера (aws CLI подменён заглушкой)", () => {
  /** Заглушка aws: cp записывает размер файла в sidecar, head-object отдаёт его (или заданный в STUB_HEAD_SIZE). */
  function fakeAws(dir: string) {
    const bin = path.join(dir, "bin");
    mkdirSync(bin, { recursive: true });
    const log = path.join(dir, "aws.log");
    const script = `#!/bin/sh
echo "$@" >> "${log}"
case "$1 $2" in
  "s3 cp") wc -c < "$3" | tr -d ' ' > "${dir}/size" ;;
  "s3api head-object") if [ -n "\${STUB_HEAD_SIZE:-}" ]; then echo "$STUB_HEAD_SIZE"; else cat "${dir}/size"; fi ;;
esac
`;
    writeFileSync(path.join(bin, "aws"), script);
    chmodSync(path.join(bin, "aws"), 0o755);
    return { bin, log };
  }

  it("копия уходит в бакет и размер в хранилище совпадает", () => {
    const { db, backups, dir } = setup();
    const fake = fakeAws(dir);
    const r = sh("backup.sh", [], {
      DB_PATH: db,
      BACKUP_DIR: backups,
      BACKUP_PASSPHRASE: PASS,
      S3_BUCKET: "ent-backups",
      S3_ENDPOINT: "https://s3.example.test",
      S3_PREFIX: "pilot",
      PATH: `${fake.bin}:${process.env.PATH}`,
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain("копия отправлена: s3://ent-backups/pilot/app-");
    const log = readFileSync(fake.log, "utf8");
    expect(log).toContain("s3 cp");
    expect(log).toContain("--endpoint-url https://s3.example.test");
    expect(log).toContain("s3api head-object");
  });

  it("если в хранилище файл другого размера — копия считается неудачной", () => {
    const { db, backups, dir } = setup();
    const fake = fakeAws(dir);
    const r = sh("backup.sh", [], {
      DB_PATH: db,
      BACKUP_DIR: backups,
      BACKUP_PASSPHRASE: PASS,
      S3_BUCKET: "ent-backups",
      STUB_HEAD_SIZE: "1",
      PATH: `${fake.bin}:${process.env.PATH}`,
    });
    expect(r.code).toBe(1);
    expect(r.out).toContain("не совпадает по размеру");
  });

  it("без aws CLI отправка не притворяется успешной", () => {
    const { db, backups, dir } = setup();
    // Каталог инструментов со всем нужным, кроме aws
    const tools = path.join(dir, "tools");
    mkdirSync(tools, { recursive: true });
    for (const name of ["sqlite3", "openssl", "gzip", "gunzip", "find", "wc", "tr", "date", "basename", "mkdir", "rm", "cp", "cat", "sh", "sed", "dirname"]) {
      const found = spawnSync("/bin/sh", ["-c", `command -v ${name}`], { encoding: "utf8" }).stdout.trim();
      if (found) symlinkSync(found, path.join(tools, name));
    }
    const r = sh("backup.sh", [], {
      DB_PATH: db,
      BACKUP_DIR: backups,
      BACKUP_PASSPHRASE: PASS,
      S3_BUCKET: "ent-backups",
      PATH: tools,
    });
    expect(r.code).toBe(1);
    expect(r.out).toContain("aws CLI");
  });
});
