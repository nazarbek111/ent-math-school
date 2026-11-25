import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { hashToken, normalizeInviteCode } from "../src/lib/secrets";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Модули с server-only не должны падать в тестах (не Server Component)
vi.mock("server-only", () => ({}));

type Mods = {
  accounts: typeof import("../src/lib/accounts");
  auth: typeof import("../src/lib/auth");
  rateLimit: typeof import("../src/lib/rate-limit").rateLimit;
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};

let m: Mods;

beforeAll(async () => {
  // Отдельная временная база: local.db не трогаем
  const dir = mkdtempSync(path.join(tmpdir(), "ent-auth-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  execSync("npx drizzle-kit push --force", {
    stdio: "pipe",
    env: { ...process.env },
    cwd: path.resolve(import.meta.dirname, ".."),
  });
  m = {
    accounts: await import("../src/lib/accounts"),
    auth: await import("../src/lib/auth"),
    rateLimit: (await import("../src/lib/rate-limit")).rateLimit,
    db: (await import("../src/lib/db")).db,
    schema: (await import("../src/lib/db")).schema,
  };
}, 120_000);

async function makeUser(id: string, role: "student" | "curator", email: string) {
  await m.db.insert(m.schema.users).values({ id, createdAt: new Date(), name: id, email, role, passwordHash: "x" });
}

describe("инвайты кураторов", () => {
  it("код работает один раз, второй раз — отказ", async () => {
    const { code } = await m.accounts.createInvite();
    await makeUser("inv-a", "curator", "inv-a@test.kz");
    expect(await m.accounts.consumeInvite(code, "inv-a")).toBe(true);
    expect(await m.accounts.consumeInvite(code, "inv-a")).toBe(false);
  });

  it("ввод с дефисом и в нижнем регистре тоже принимается", async () => {
    const { code } = await m.accounts.createInvite();
    const typed = code.toLowerCase();
    expect(await m.accounts.consumeInvite(typed, "inv-x")).toBe(true);
  });

  it("просроченный инвайт не работает", async () => {
    const { code } = await m.accounts.createInvite();
    await m.db.update(m.schema.invites).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(m.schema.invites.codeHash, hashToken(normalizeInviteCode(code))));
    expect(await m.accounts.consumeInvite(code, "inv-late")).toBe(false);
  });

  it("неверный код — отказ", async () => {
    expect(await m.accounts.consumeInvite("ZZZZZ-ZZZZZ", "nobody")).toBe(false);
  });

  it("releaseInvite возвращает код, если регистрация не состоялась", async () => {
    const { code } = await m.accounts.createInvite();
    expect(await m.accounts.consumeInvite(code, "inv-rollback")).toBe(true);
    await m.accounts.releaseInvite("inv-rollback");
    expect(await m.accounts.consumeInvite(code, "inv-other")).toBe(true);
  });
});

describe("одноразовые токены (сброс пароля, подтверждение email)", () => {
  it("токен погашается один раз и только своим видом", async () => {
    await makeUser("tok-1", "student", "tok-1@test.kz");
    const token = await m.accounts.issueAuthToken("tok-1", "reset");
    expect(await m.accounts.consumeAuthToken(token, "verify")).toBeNull(); // не тот вид
    expect(await m.accounts.consumeAuthToken(token, "reset")).toBe("tok-1");
    expect(await m.accounts.consumeAuthToken(token, "reset")).toBeNull(); // повтор
  });

  it("просроченный токен не работает", async () => {
    await makeUser("tok-2", "student", "tok-2@test.kz");
    const token = await m.accounts.issueAuthToken("tok-2", "reset");
    await m.db
      .update(m.schema.authTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(m.schema.authTokens.tokenHash, hashToken(token)));
    expect(await m.accounts.consumeAuthToken(token, "reset")).toBeNull();
  });

  it("в базе лежит только хэш токена", async () => {
    await makeUser("tok-3", "student", "tok-3@test.kz");
    const token = await m.accounts.issueAuthToken("tok-3", "verify");
    const rows = await m.db.select().from(m.schema.authTokens).where(eq(m.schema.authTokens.userId, "tok-3"));
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token);
    expect(rows[0].tokenHash).toBe(hashToken(token));
  });
});

describe("rate limit в базе", () => {
  it("пропускает лимит запросов и блокирует следующий", async () => {
    expect(await m.rateLimit("rl-test", 2, 60_000)).toBe(true);
    expect(await m.rateLimit("rl-test", 2, 60_000)).toBe(true);
    expect(await m.rateLimit("rl-test", 2, 60_000)).toBe(false);
  });

  it("ключи разных пользователей независимы", async () => {
    expect(await m.rateLimit("rl-other", 1, 60_000)).toBe(true);
    expect(await m.rateLimit("rl-other-2", 1, 60_000)).toBe(true);
  });

  it("после окна счётчик сбрасывается", async () => {
    expect(await m.rateLimit("rl-window", 1, 60_000)).toBe(true);
    expect(await m.rateLimit("rl-window", 1, 60_000)).toBe(false);
    await m.db
      .update(m.schema.rateLimits)
      .set({ resetAt: Date.now() - 1 })
      .where(eq(m.schema.rateLimits.key, hashToken("rl-window")));
    expect(await m.rateLimit("rl-window", 1, 60_000)).toBe(true);
  });

  it("в базе не хранится исходный ключ (с email)", async () => {
    await m.rateLimit("login:secret@example.kz", 5, 60_000);
    const rows = await m.db.select().from(m.schema.rateLimits);
    expect(rows.some((r) => r.key.includes("secret@example.kz"))).toBe(false);
  });
});

describe("отключение куратора", () => {
  it("вход закрыт, код не работает, ученики отвязаны, данные сохранены", async () => {
    await makeUser("cur-1", "curator", "cur-1@test.kz");
    await m.db.update(m.schema.users).set({ curatorCode: "CODE01" }).where(eq(m.schema.users.id, "cur-1"));
    await makeUser("stu-1", "student", "stu-1@test.kz");
    await m.db.update(m.schema.users).set({ curatorId: "cur-1" }).where(eq(m.schema.users.id, "stu-1"));
    const { token } = await m.auth.createSession("cur-1");

    expect(await m.accounts.disableCurator("cur-1")).toBe(true);

    const [cur] = await m.db.select().from(m.schema.users).where(eq(m.schema.users.id, "cur-1"));
    expect(cur.disabledAt).not.toBeNull();
    expect(cur.curatorCode).toBeNull();
    expect(cur.role).toBe("curator"); // данные и роль сохранены

    const [stu] = await m.db.select().from(m.schema.users).where(eq(m.schema.users.id, "stu-1"));
    expect(stu.curatorId).toBeNull();

    const left = await m.db.select().from(m.schema.sessions).where(eq(m.schema.sessions.userId, "cur-1"));
    expect(left).toHaveLength(0);
    expect(token.length).toBeGreaterThan(0);
  });

  it("ученика нельзя отключить как куратора", async () => {
    await makeUser("stu-2", "student", "stu-2@test.kz");
    expect(await m.accounts.disableCurator("stu-2")).toBe(false);
  });

  it("список кураторов считает учеников", async () => {
    await makeUser("cur-2", "curator", "cur-2@test.kz");
    await makeUser("stu-3", "student", "stu-3@test.kz");
    await m.db.update(m.schema.users).set({ curatorId: "cur-2" }).where(eq(m.schema.users.id, "stu-3"));
    const list = await m.accounts.listCurators();
    expect(list.find((c) => c.id === "cur-2")?.students).toBe(1);
  });
});

describe("выход на всех устройствах", () => {
  it("revokeAllSessions завершает все сессии пользователя", async () => {
    await makeUser("sess-1", "student", "sess-1@test.kz");
    await m.auth.createSession("sess-1");
    await m.auth.createSession("sess-1");
    await m.accounts.revokeAllSessions("sess-1");
    const left = await m.db.select().from(m.schema.sessions).where(eq(m.schema.sessions.userId, "sess-1"));
    expect(left).toHaveLength(0);
  });
});
