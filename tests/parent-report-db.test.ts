import { freshSchemaDb } from "./support/schema-template";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { almatyDateKey, dayAdd, isSunday } from "../src/lib/plan-rules";

vi.mock("server-only", () => ({}));

/**
 * Отчёт родителю: код по согласию ученика, одноразовость и срок, отчёт без ответов и имени, воскресная выборка,
 * отвязка по /stop. Telegram в тестах не включён (нет токена), поэтому отправку проверяем через выборку и формат.
 */
type Mods = {
  pr: typeof import("../src/lib/parent-report");
  tg: typeof import("../src/lib/telegram");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};

let m: Mods;
const STUDENT = "b1000000-0000-4000-8000-000000000001";
const CHAT_A = "900001";
const CHAT_B = "900002";
const DAY = 24 * 60 * 60 * 1000;
const STUDENT_NAME = "Айжан Тестова";

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-parent-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  freshSchemaDb(process.env.DATABASE_URL!.replace(/^file:/, ""));
  const { db, schema } = await import("../src/lib/db");
  m = {
    pr: await import("../src/lib/parent-report"),
    tg: await import("../src/lib/telegram"),
    db,
    schema,
  };
  const now = new Date();
  await db.insert(schema.subjects).values([{ id: "math", nameRu: "Математика", nameKz: "Математика", sortOrder: 1 }]);
  await db.insert(schema.topics).values({ id: "alg", subjectId: "math", sectionRu: "Алгебра", sectionKz: "Алгебра", nameRu: "Тема", nameKz: "Тақырып", sortOrder: 1 });
  await db.insert(schema.users).values({ id: STUDENT, createdAt: now, name: STUDENT_NAME, role: "student" });
}, 120_000);

describe("код родителя", () => {
  it("код выдаётся по согласию: в базе только хеш, код работает один раз", async () => {
    const code = await m.pr.createParentCode(STUDENT, "ru");
    const rows = await m.db.select().from(m.schema.parentCodes).where(eq(m.schema.parentCodes.studentId, STUDENT));
    expect(rows).toHaveLength(1);
    expect(rows[0].codeHash).not.toBe(code);
    expect(rows[0].codeHash).toHaveLength(64);
    expect(await m.pr.isParentCodeActive(code)).toBe(true);

    const got = await m.pr.consumeParentCode(code, CHAT_A);
    expect(got).toEqual({ lang: "ru", studentId: STUDENT });
    expect(await m.pr.consumeParentCode(code, CHAT_B)).toBeNull();
    expect(await m.pr.isParentCodeActive(code)).toBe(false);
  });

  it("новый код гасит прежний неиспользованный", async () => {
    const first = await m.pr.createParentCode(STUDENT, "kz");
    const second = await m.pr.createParentCode(STUDENT, "kz");
    expect(await m.pr.consumeParentCode(first, CHAT_B)).toBeNull();
    expect(await m.pr.consumeParentCode(second, CHAT_B)).toEqual({ lang: "kz", studentId: STUDENT });
  });

  it("код после 15 минут не работает", async () => {
    const old = Date.now() - 16 * 60 * 1000;
    const code = await m.pr.createParentCode(STUDENT, "ru", old);
    expect(await m.pr.isParentCodeActive(code)).toBe(false);
    expect(await m.pr.consumeParentCode(code, "900009")).toBeNull();
  });

  it("родитель подключён: событие записано, отвязка по /stop убирает только этот чат", async () => {
    const before = await m.db.select().from(m.schema.events).where(and(eq(m.schema.events.userId, STUDENT), eq(m.schema.events.name, "parent_linked")));
    expect(before.length).toBeGreaterThan(0);
    expect(await m.pr.parentCount(STUDENT)).toBeGreaterThanOrEqual(1);
    await m.tg.unlinkChat(CHAT_A);
    const rest = await m.db.select().from(m.schema.parentLinks).where(eq(m.schema.parentLinks.chatId, CHAT_A));
    expect(rest).toHaveLength(0);
  });

  it("отключение со стороны сайта снимает всех родителей", async () => {
    const code = await m.pr.createParentCode(STUDENT, "ru");
    await m.pr.consumeParentCode(code, CHAT_A);
    await m.pr.unlinkParents(STUDENT);
    expect(await m.pr.parentCount(STUDENT)).toBe(0);
  });
});

describe("отчёт за неделю", () => {
  it("агрегаты без ответов и имени; без прогноза — честная строка", async () => {
    const report = await m.pr.buildWeeklyReport(STUDENT, "ru");
    expect(report.daysDone).toBe(0);
    expect(report.tasks).toBe(0);
    expect(report.forecast).toBeNull();
    const text = m.pr.formatWeeklyReport(report, "ru");
    expect(text).toContain("Дни занятий: 0 из 7");
    expect(text).toContain("Прогноз по профилю появится после 20 ответов");
    expect(text).not.toContain(STUDENT_NAME);
    expect(text).toContain("В отчёт не входят ответы ученика и переписка");
  });

  it("день плана закрыт в этом месяце — учитывается как день занятий", async () => {
    const today = almatyDateKey(Date.now());
    const attemptId = "b2000000-0000-4000-8000-000000000001";
    await m.db.insert(m.schema.attempts).values({ id: attemptId, userId: STUDENT, subjectId: "math", mode: "plan", questionIds: "[]", startedAt: new Date() });
    await m.db.insert(m.schema.planDays).values({ userId: STUDENT, subjectId: "math", day: today, attemptId, completedAt: new Date() });
    const report = await m.pr.buildWeeklyReport(STUDENT, "ru");
    expect(report.daysDone).toBe(1);
    expect(m.pr.formatWeeklyReport(report, "ru")).toContain("Дни занятий: 1 из 7");
  });

  it("казахский текст отчёта на языке родителя", async () => {
    const report = await m.pr.buildWeeklyReport(STUDENT, "kz");
    const text = m.pr.formatWeeklyReport(report, "kz");
    expect(text).toContain("Сабақ күндері");
    expect(text).toContain("/stop");
  });
});

describe("воскресная рассылка", () => {
  it("день отчёта — воскресенье по Алматы", async () => {
    let sunday = almatyDateKey(Date.now());
    while (!isSunday(sunday)) sunday = dayAdd(sunday, 1);
    expect(m.pr.isReportDay(Date.parse(`${sunday}T12:00:00+05:00`))).toBe(true);
    expect(m.pr.isReportDay(Date.parse(`${dayAdd(sunday, -1)}T12:00:00+05:00`))).toBe(false);
  });

  it("выборка: чат, которому отчёт за сегодня уже ушёл, не попадает", async () => {
    const code = await m.pr.createParentCode(STUDENT, "ru");
    await m.pr.consumeParentCode(code, CHAT_B);
    const today = almatyDateKey(Date.now());
    expect((await m.pr.dueParentLinks(today)).map((l) => l.chatId)).toContain(CHAT_B);
    await m.pr.markParentReported(CHAT_B, today);
    expect((await m.pr.dueParentLinks(today)).map((l) => l.chatId)).not.toContain(CHAT_B);
    // на следующей неделе снова попадает
    expect((await m.pr.dueParentLinks(dayAdd(today, 7))).map((l) => l.chatId)).toContain(CHAT_B);
  });

  it("без Telegram (нет токена) рассылка ничего не делает", async () => {
    expect(await m.tg.sendParentReports(Date.parse("2026-12-06T12:00:00+05:00"))).toEqual({ sent: 0, removed: 0, failed: 0 });
  });
});
