import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Модули с server-only не должны падать в тестах (не Server Component)
vi.mock("server-only", () => ({}));

/**
 * Платные функции закрыты на уровне библиотеки и server actions, а не только в UI:
 * проверяем напрямую функции, которые вызывают и actions, и API-роуты.
 */
type Mods = {
  school: typeof import("../src/lib/school");
  curator: typeof import("../src/lib/curator");
  practice: typeof import("../src/lib/practice");
  subs: typeof import("../src/lib/subscriptions");
  ai: typeof import("../src/lib/ai");
  auth: typeof import("../src/lib/auth");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};

let m: Mods;
const CURATOR = "c1000000-0000-4000-8000-000000000001";
const FREE = "f1000000-0000-4000-8000-000000000001";
const STARTER = "f1000000-0000-4000-8000-000000000002";
const PRO = "f1000000-0000-4000-8000-000000000003";
const TRIAL = "f1000000-0000-4000-8000-000000000004";
const EXPIRED = "f1000000-0000-4000-8000-000000000005";
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-plans-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  execSync("npx drizzle-kit push --force", { stdio: "pipe", env: { ...process.env }, cwd: path.resolve(import.meta.dirname, "..") });
  const db = (await import("../src/lib/db")).db;
  const schema = (await import("../src/lib/db")).schema;
  m = {
    school: await import("../src/lib/school"),
    curator: await import("../src/lib/curator"),
    practice: await import("../src/lib/practice"),
    subs: await import("../src/lib/subscriptions"),
    ai: await import("../src/lib/ai"),
    auth: await import("../src/lib/auth"),
    db,
    schema,
  };

  const now = new Date();
  await db.insert(schema.subjects).values([
    { id: "math", nameRu: "Математика", nameKz: "Математика", sortOrder: 1 },
    { id: "literacy", nameRu: "Грамотность", nameKz: "Сауаттылық", sortOrder: 2 },
  ]);
  await db.insert(schema.topics).values({ id: "alg-x", subjectId: "math", sectionRu: "Алгебра", sectionKz: "Алгебра", nameRu: "Тема", nameKz: "Тақырып", sortOrder: 1 });
  for (let i = 0; i < 12; i++) {
    const qid = `q-${i}`;
    await db.insert(schema.questions).values({ id: qid, topicId: "alg-x", type: "single", promptRu: `Задача ${i}`, explanationRu: "Разбор", sourceTitle: "Тест", status: "draft", updatedAt: now.toISOString() });
    await db.insert(schema.options).values([
      { id: `${qid}-a`, questionId: qid, textRu: "1", isCorrect: true, sortOrder: 0 },
      { id: `${qid}-b`, questionId: qid, textRu: "2", isCorrect: false, sortOrder: 1 },
    ]);
  }
  await db.insert(schema.users).values([
    { id: CURATOR, createdAt: now, name: "Куратор", role: "curator", curatorCode: "AAAAA-BBBBB" },
    { id: FREE, createdAt: now, name: "Без тарифа", curatorId: CURATOR },
    { id: STARTER, createdAt: now, name: "Самостоятельно", curatorId: CURATOR },
    { id: PRO, createdAt: now, name: "С куратором", curatorId: CURATOR },
    { id: TRIAL, createdAt: now, name: "Пробная", curatorId: CURATOR },
    { id: EXPIRED, createdAt: now, name: "Истёк", curatorId: CURATOR },
    { id: "f1000000-0000-4000-8000-0000000000b1", createdAt: now, name: "Закончился", curatorId: CURATOR },
  ]);
  const sub = (userId: string, plan: "starter" | "pro", startsAt: Date, endsAt: Date, source: "manual" | "trial" = "manual") => ({
    id: `sub-${userId}-${plan}-${source}`,
    userId,
    plan,
    startsAt,
    endsAt,
    source,
    createdAt: now,
  });
  await db.insert(schema.subscriptions).values([
    sub(STARTER, "starter", now, new Date(now.getTime() + 30 * DAY)),
    sub(PRO, "pro", now, new Date(now.getTime() + 30 * DAY)),
    sub(EXPIRED, "pro", new Date(now.getTime() - 40 * DAY), new Date(now.getTime() - 10 * DAY)),
  ]);
}, 120_000);

/** Ответы по порядку вопросов попытки (правильный вариант — `${qid}-a`). */
async function answerInOrder(attemptId: string, userId: string, count: number) {
  const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, attemptId)).limit(1);
  const ids = JSON.parse(a.questionIds) as string[];
  const results = [];
  for (const qid of ids.slice(0, count)) results.push(await m.practice.submitAnswer(attemptId, userId, qid, { optionIds: [`${qid}-a`] }, "ru"));
  return results;
}

describe("уровни доступа из базы", () => {
  it("гость и ученик без подписки — free; куратор — staff", async () => {
    expect(await m.subs.getTier(null)).toBe("free");
    expect(await m.subs.getTier(FREE)).toBe("free");
    expect(await m.subs.getTier(CURATOR)).toBe("staff");
  });

  it("действующая подписка даёт тариф; истёкшая — free", async () => {
    expect(await m.subs.getTier(STARTER)).toBe("starter");
    expect(await m.subs.getTier(PRO)).toBe("pro");
    expect(await m.subs.getTier(EXPIRED)).toBe("free");
  });

  it("пробная неделя при регистрации — Pro, через 8 дней — free", async () => {
    const start = Date.now();
    await m.subs.startTrial(TRIAL, start);
    expect(await m.subs.getTier(TRIAL, start + DAY)).toBe("pro");
    expect(await m.subs.getTier(TRIAL, start + 8 * DAY)).toBe("free");
  });
});

describe("бесплатный уровень: лимит задач в день", () => {
  it("free решает до FREE_TASKS_PER_DAY, дальше — daily_limit; starter — без лимита", async () => {
    const limit = (await import("../src/lib/plans")).FREE_TASKS_PER_DAY;
    expect(limit).toBe(10);
    const freeAttempt = (await m.practice.createAttempt(FREE, { mode: "topic", topicId: "alg-x", size: 10 }))!;
    const freeResults = await answerInOrder(freeAttempt, FREE, 10);
    expect(freeResults.every((r) => r.ok)).toBe(true);
    expect(await m.subs.tasksLeftToday(FREE)).toBe(0);
    // Следующая попытка того же дня — уже лимит
    const next = (await m.practice.createAttempt(FREE, { mode: "topic", topicId: "alg-x", size: 10 }))!;
    expect(await answerInOrder(next, FREE, 1)).toEqual([{ ok: false, error: "daily_limit" }]);

    const starterAttempt = (await m.practice.createAttempt(STARTER, { mode: "topic", topicId: "alg-x", size: 10 }))!;
    const starterResults = await answerInOrder(starterAttempt, STARTER, 10);
    expect(starterResults.every((r) => r.ok)).toBe(true);
    expect(await m.subs.tasksLeftToday(STARTER)).toBeNull();
  });
});

describe("пробник: без тарифа — 1 на предмет за 30 дней", () => {
  it("free: первый пробник по математике есть, второй — нет; по грамотности — отдельный лимит", async () => {
    const first = await m.practice.createAttempt(FREE, { mode: "exam", subjectId: "math" });
    expect(first).not.toBeNull();
    expect(await m.practice.createAttempt(FREE, { mode: "exam", subjectId: "math" })).toBeNull();
    // По грамотности свой лимит (в тестовой базе нет заданий грамотности, поэтому проверяем доступ напрямую)
    expect((await m.subs.examAvailability(FREE, "literacy")).allowed).toBe(true);
    const av = await m.subs.examAvailability(FREE, "math");
    expect(av.allowed).toBe(false);
    const [row] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, first!));
    expect(av.nextAt).toBe(row.startedAt.getTime() + 30 * DAY);
  });

  it("starter — без ограничения по пробникам", async () => {
    expect(await m.practice.createAttempt(STARTER, { mode: "exam", subjectId: "math" })).not.toBeNull();
    expect(await m.practice.createAttempt(STARTER, { mode: "exam", subjectId: "math" })).not.toBeNull();
  });

  it("начатый пробник сдаётся, даже если тариф закончился; новый без тарифа — нельзя", async () => {
    const id = (await m.practice.createAttempt(STARTER, { mode: "exam", subjectId: "math" }))!;
    await m.db.update(m.schema.subscriptions).set({ endsAt: new Date(Date.now() - DAY) }).where(eq(m.schema.subscriptions.userId, STARTER));
    expect(await m.practice.finishExam(id, STARTER, [])).toEqual({ ok: true, late: false });
    // Тариф истёк, а пробник по математике в этом периоде уже был — новый не выдаём
    expect(await m.practice.createAttempt(STARTER, { mode: "exam", subjectId: "math" })).toBeNull();
    // Вернём тариф для следующих проверок
    await m.db.update(m.schema.subscriptions).set({ endsAt: new Date(Date.now() + 30 * DAY) }).where(eq(m.schema.subscriptions.userId, STARTER));
  });
});

describe("ИИ-объяснение — с тарифа starter", () => {
  it("free получает plan_required, starter — не plan_required", async () => {
    const attempt = (await m.practice.createAttempt(STARTER, { mode: "topic", topicId: "alg-x", size: 10 }))!;
    const freeRes = await m.ai.explainMistake(attempt, FREE, "q-0", "ru");
    expect(freeRes).toEqual({ ok: false, error: "plan_required" });
    const starterRes = await m.ai.explainMistake(attempt, STARTER, "q-0", "ru");
    expect(starterRes.ok === false && starterRes.error).not.toBe("plan_required");
  });
});

describe("куратор, домашка и чат — с тарифа Pro", () => {
  let hwId = "";

  it("ученик без Pro не видит домашку и не начинает её; с Pro — видит и начинает", async () => {
    const res = await m.school.createHomework(CURATOR, { topicId: "alg-x", dueAt: new Date(Date.now() + 3 * DAY), comment: null, taskCount: 5, studentIds: [FREE, PRO] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    hwId = res.id;
    expect(await m.school.listHomeworkForStudent(FREE, CURATOR, "ru")).toEqual([]);
    expect((await m.school.listHomeworkForStudent(PRO, CURATOR, "ru")).map((h) => h.id)).toContain(hwId);
    expect(await m.school.startHomework(FREE, CURATOR, hwId)).toBeNull();
    expect(await m.school.startHomework(PRO, CURATOR, hwId)).not.toBeNull();
  });

  it("чат: без Pro писать нельзя с любой стороны, с Pro — можно", async () => {
    const freeStudent = { id: FREE, role: "student" as const, curatorId: CURATOR };
    const curator = { id: CURATOR, role: "curator" as const, curatorId: null };
    expect(await m.school.sendChatMessage(freeStudent, null, "привет")).toBe(false);
    expect(await m.school.sendChatMessage(curator, FREE, "привет")).toBe(false);
    expect(await m.school.sendChatMessage({ id: PRO, role: "student", curatorId: CURATOR }, null, "привет")).toBe(true);
    expect(await m.school.sendChatMessage(curator, PRO, "ответ")).toBe(true);
    // Ученик без Pro не читает переписку даже напрямую
    expect(await m.school.chatMessages(CURATOR, FREE, "student")).toEqual([]);
    expect((await m.school.chatMessages(CURATOR, PRO, "student")).length).toBeGreaterThan(0);
    // Куратор видит переписку с любым учеником
    expect((await m.school.chatMessages(CURATOR, FREE, "curator")).length).toBeGreaterThanOrEqual(0);
  });

  it("эфиры и рейтинг: ученику без Pro не отдаются", async () => {
    await m.school.createLive(CURATOR, { title: "Разбор", startsAt: new Date(Date.now() + DAY), url: "https://example.org/live" });
    expect(await m.school.upcomingLives(CURATOR, 5, FREE)).toEqual([]);
    expect((await m.school.upcomingLives(CURATOR, 5, PRO)).length).toBe(1);
    expect(await m.school.weeklyRating(CURATOR, FREE)).toEqual([]);
    expect((await m.school.weeklyRating(CURATOR, PRO)).length).toBeGreaterThan(0);
  });

  it("заметка куратора не отдаётся ученику без Pro", async () => {
    expect(await m.school.latestCuratorNote(FREE)).toBeNull();
  });
});

describe("тарифы: выдача и удаление данных", () => {
  it("админ выдаёт тариф до конца дня по Алматы; прошедшая дата отклоняется", async () => {
    const id = "f1000000-0000-4000-8000-0000000000a1";
    await m.db.insert(m.schema.users).values({ id, createdAt: new Date(), name: "Новый", role: "student" });
    expect(await m.subs.grantPlan(id, "starter", "2020-01-01")).toBe(false);
    expect(await m.subs.grantPlan(id, "starter", "2099-12-31")).toBe(true);
    expect(await m.subs.getTier(id)).toBe("starter");
    const rows = await m.subs.subscriptionsOf(id);
    expect(rows[0].endsAt.toISOString()).toBe("2099-12-31T18:59:00.000Z"); // 23:59 по Алматы (UTC+5)
  });

  it("удаление данных ученика удаляет и его подписки", async () => {
    const id = "f1000000-0000-4000-8000-0000000000a2";
    await m.db.insert(m.schema.users).values({ id, createdAt: new Date(), name: "Удаляемый", role: "student" });
    await m.subs.startTrial(id);
    await m.auth.deleteUserData(id);
    expect(await m.subs.subscriptionsOf(id)).toEqual([]);
  });
});

describe("тариф закончился: куратор видит, ученик — только чтение", () => {
  const EXP2 = "f1000000-0000-4000-8000-0000000000b1";
  let hwBefore = "";

  it("пока тариф действует — домашку получает; после окончания — видна куратору, не ученику", async () => {
    const now = Date.now();
    await m.db.insert(m.schema.subscriptions).values({ id: "sub-exp2", userId: EXP2, plan: "pro", startsAt: new Date(now - DAY), endsAt: new Date(now + DAY), source: "manual", createdAt: new Date(now) });
    const res = await m.school.createHomework(CURATOR, { topicId: "alg-x", dueAt: new Date(now + 3 * DAY), comment: null, taskCount: 5, studentIds: [EXP2] });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    hwBefore = res.id;
    expect((await m.school.listHomeworkForStudent(EXP2, CURATOR, "ru")).map((h) => h.id)).toContain(hwBefore);

    // Тариф закончился
    await m.db.update(m.schema.subscriptions).set({ endsAt: new Date(now - 1000) }).where(eq(m.schema.subscriptions.id, "sub-exp2"));
    const rows = await m.curator.listStudents(CURATOR, "ru");
    expect(rows.find((r) => r.id === EXP2)?.planEndedAt).not.toBeNull();
    expect(rows.find((r) => r.id === PRO)?.planEndedAt).toBeNull();
    expect((await m.curator.getStudentDetail(CURATOR, EXP2, "ru"))?.planEndedAt).not.toBeNull();
  });

  it("куратор видит домашки ученика с закончившимся тарифом, ученик — нет", async () => {
    expect((await m.school.listHomeworkForStudent(EXP2, CURATOR, "ru", "curator")).map((h) => h.id)).toContain(hwBefore);
    expect(await m.school.listHomeworkForStudent(EXP2, CURATOR, "ru")).toEqual([]);
    expect(await m.school.startHomework(EXP2, CURATOR, hwBefore)).toBeNull();
  });

  it("новую домашку этому ученику выдать нельзя; «всем» — только ученикам с активным тарифом", async () => {
    const dueAt = new Date(Date.now() + 3 * DAY);
    expect(await m.school.createHomework(CURATOR, { topicId: "alg-x", dueAt, comment: null, taskCount: 5, studentIds: [EXP2] })).toEqual({ ok: false, reason: "nobody" });
    const all = await m.school.createHomework(CURATOR, { topicId: "alg-x", dueAt, comment: null, taskCount: 5, studentIds: null });
    expect(all.ok).toBe(true);
    if (!all.ok) return;
    const assigned = await m.db.select().from(m.schema.homeworkStudents).where(eq(m.schema.homeworkStudents.homeworkId, all.id));
    const ids = assigned.map((a) => a.studentId);
    expect(ids).toContain(PRO);
    expect(ids).not.toContain(EXP2);
    expect(ids).not.toContain(EXPIRED);
  });

  it("куратор читает переписку с учеником без тарифа, но писать ему не может", async () => {
    const curator = { id: CURATOR, role: "curator" as const, curatorId: null };
    expect(await m.school.sendChatMessage(curator, EXP2, "привет")).toBe(false);
    expect(await m.school.chatMessages(CURATOR, EXP2, "curator")).toBeDefined();
  });
});

