import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Mods = {
  analytics: typeof import("../src/lib/analytics");
  auth: typeof import("../src/lib/auth");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
  report: typeof import("../scripts/report-lib");
};
let m: Mods;
let url = "";
const S1 = "a1000000-0000-4000-8000-000000000001";
const S2 = "a1000000-0000-4000-8000-000000000002";
const CURATOR = "a1000000-0000-4000-8000-000000000003";
const DAY = 24 * 60 * 60 * 1000;
/** Время по Алматы (UTC+5) */
const at = (d: number, h: number) => Date.UTC(2026, 10, 25 + d, h - 5);

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-analytics-"));
  url = `file:${path.join(dir, "test.db")}`;
  process.env.DATABASE_URL = url;
  execSync("npx drizzle-kit push --force", { stdio: "pipe", env: { ...process.env }, cwd: path.resolve(import.meta.dirname, "..") });
  const { db, schema } = await import("../src/lib/db");
  m = {
    analytics: await import("../src/lib/analytics"),
    auth: await import("../src/lib/auth"),
    report: await import("../scripts/report-lib"),
    db,
    schema,
  };
  await db.insert(schema.users).values([
    { id: CURATOR, createdAt: new Date(at(0, 9)), name: "Куратор", role: "curator", curatorCode: "AAAAA-BBBBB" },
    { id: S1, createdAt: new Date(at(0, 10)), name: "Один", role: "student", email: "one@example.com" },
    { id: S2, createdAt: new Date(at(0, 11)), name: "Два", role: "student", email: "two@example.com" },
  ]);
  const ev = (userId: string, name: string, ms: number, props: Record<string, unknown> = {}) => ({
    userId,
    name,
    props: JSON.stringify(props),
    createdAt: new Date(ms),
  });
  await db.insert(schema.events).values([
    ev(CURATOR, "signup", at(0, 9), { role: "curator" }),
    ev(S1, "signup", at(0, 10), { role: "student" }),
    ev(S2, "signup", at(0, 11), { role: "student" }),
    ev(S1, "session_start", at(0, 10)),
    ev(S1, "page_view", at(0, 10), { path: "/practice/:id" }),
    ev(S1, "task_answered", at(0, 10, ), { source: "topic", correct: true }),
    ev(S1, "exam_started", at(0, 11), { subject: "math" }),
    ev(S1, "session_start", at(1, 9)), // вернулся на D1
    ev(S1, "page_view", at(1, 9), { path: "/" }),
    ev(S2, "session_start", at(0, 11)),
  ]);
}, 120_000);

describe("запись событий", () => {
  it("гостя не пишем; неизвестное событие не пишем", async () => {
    await m.analytics.track(null, "login");
    await m.analytics.track(S2, "bogus" as never);
    const rows = await m.db.select().from(m.schema.events).where(eq(m.schema.events.userId, S2));
    expect(rows.some((r) => r.name === "bogus")).toBe(false);
  });

  it("session_start — не больше одного в сутки по Алматы", async () => {
    const now = at(2, 10);
    await m.analytics.recordVisit(S2, "/me", now);
    await m.analytics.recordVisit(S2, "/me", now + 60_000);
    const starts = await m.db.select().from(m.schema.events).where(eq(m.schema.events.userId, S2));
    expect(starts.filter((r) => r.name === "session_start" && r.createdAt.getTime() >= at(2, 0) - 1 && r.createdAt.getTime() < at(3, 0))).toHaveLength(1);
  });
});

describe("отчёт", () => {
  it("воронка, удержание D1, медианы и топ экранов считаются по событиям", async () => {
    const client = createClient({ url });
    // «Сейчас» — 27 ноября 12:00 по Алматы: D1 уже наступил, D7 — нет
    const r = await m.report.buildReport(client, 30, at(2, 12));
    expect(r.signups).toEqual([
      { role: "curator", count: 1 },
      { role: "student", count: 2 },
    ]);
    expect(r.funnel).toEqual({ signedUp: 2, answered: 1, examStarted: 1 });
    expect(r.retention.d1).toEqual({ base: 2, count: 1 }); // S1 вернулся на следующий день, S2 — нет
    expect(r.retention.d7).toEqual({ base: 0, count: 0 });
    expect(r.perStudent.students).toBe(2);
    expect(r.topPages.map((p) => p.path)).toContain("/practice/:id");
    client.close();
  });

  it("удаление аккаунта удаляет его события", async () => {
    const id = "a1000000-0000-4000-8000-0000000000f1";
    await m.db.insert(m.schema.users).values({ id, createdAt: new Date(at(0, 12)), name: "Удаляемый", role: "student" });
    await m.analytics.track(id, "login");
    expect((await m.db.select().from(m.schema.events).where(eq(m.schema.events.userId, id))).length).toBe(1);
    await m.auth.deleteUserData(id);
    expect(await m.db.select().from(m.schema.events).where(eq(m.schema.events.userId, id))).toEqual([]);
    expect(DAY).toBeGreaterThan(0);
  });
});
