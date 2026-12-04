import { freshSchemaDb } from "./support/schema-template";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PROFILE_SECTION_ORDER, almatyDateKey, dayAdd } from "../src/lib/plan-rules";

/** Темы теста: по одной на раздел спецификации (t0 — Числа, …). */
const TOPIC_IDS = PROFILE_SECTION_ORDER.map((_, i) => `t${i}`);

vi.mock("server-only", () => ({}));

/**
 * Сквозной сценарий плана на настоящей базе (шаблон схемы): диагностика → план на день → выполнение →
 * серия → ловушки. Без HTTP: проверяем функции, которые вызывают и actions, и API.
 */
type Mods = {
  plan: typeof import("../src/lib/study-plan");
  practice: typeof import("../src/lib/practice");
  traps: typeof import("../src/lib/traps");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};

let m: Mods;
const FREE = "a1000000-0000-4000-8000-000000000001";
const PRO = "a1000000-0000-4000-8000-000000000002";
const SKIP = "a1000000-0000-4000-8000-000000000003";
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-plan-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  freshSchemaDb(process.env.DATABASE_URL!.replace(/^file:/, ""));
  const { db, schema } = await import("../src/lib/db");
  m = {
    plan: await import("../src/lib/study-plan"),
    practice: await import("../src/lib/practice"),
    traps: await import("../src/lib/traps"),
    db,
    schema,
  };

  const now = new Date();
  await db.insert(schema.subjects).values([
    { id: "math", nameRu: "Математика", nameKz: "Математика", sortOrder: 1 },
    { id: "literacy", nameRu: "Грамотность", nameKz: "Сауаттылық", sortOrder: 2 },
  ]);
  await db.insert(schema.topics).values(
    PROFILE_SECTION_ORDER.map((sectionRu, i) => ({
      id: TOPIC_IDS[i],
      subjectId: "math",
      sectionRu,
      sectionKz: `Бөлім ${i + 1}`,
      nameRu: `Тема ${i + 1}`,
      nameKz: `Тақырып ${i + 1}`,
      sortOrder: i,
    })),
  );
  // В каждом разделе по 6 заданий: по два уровня 1, 2 и 3 — хватает и на диагностику, и на задание дня
  for (const topicId of TOPIC_IDS) {
    for (const [k, difficulty] of [1, 1, 2, 2, 3, 3].entries()) {
      const qid = `${topicId}-q${k}`;
      await db.insert(schema.questions).values({
        id: qid,
        topicId,
        type: "single",
        difficulty,
        promptRu: `Задача ${qid}`,
        explanationRu: "Разбор",
        sourceTitle: "Тест",
        status: "draft",
        updatedAt: now.toISOString(),
      });
      await db.insert(schema.options).values([
        { id: `${qid}-a`, questionId: qid, textRu: "верно", isCorrect: true, sortOrder: 0 },
        { id: `${qid}-b`, questionId: qid, textRu: "знак", isCorrect: false, sortOrder: 1, trap: "sign" },
        { id: `${qid}-c`, questionId: qid, textRu: "ОДЗ", isCorrect: false, sortOrder: 2, trap: "odz" },
      ]);
    }
  }
  await db.insert(schema.users).values([
    { id: FREE, createdAt: now, name: "Без тарифа" },
    { id: PRO, createdAt: now, name: "Pro" },
    { id: SKIP, createdAt: now, name: "Пропустил" },
  ]);
  await db.insert(schema.subscriptions).values({
    id: "sub-pro",
    userId: PRO,
    plan: "pro",
    startsAt: new Date(now.getTime() - DAY),
    endsAt: new Date(now.getTime() + 30 * DAY),
    source: "manual",
    createdAt: now,
  });
}, 120_000);

const today = () => almatyDateKey(Date.now());

/** Отвечает на все вопросы попытки: верно — по индексу чётному, иначе — ловушкой sign. */
async function answerAll(attemptId: string, userId: string, pick: (index: number) => "a" | "b" = (i) => (i % 2 === 0 ? "a" : "b")) {
  const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, attemptId)).limit(1);
  const ids = JSON.parse(a.questionIds) as string[];
  const results = [];
  for (const [i, qid] of ids.entries()) {
    results.push(await m.practice.submitAnswer(attemptId, userId, qid, { optionIds: [`${qid}-${pick(i)}`] }, "ru"));
  }
  return results;
}

/** Диагностика сдаётся пачкой, как пробник: ответы не проверяются по одному. */
async function submitDiagnostic(attemptId: string, userId: string, pick: (index: number) => "a" | "b" = (i) => (i % 2 === 0 ? "a" : "b")) {
  const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, attemptId)).limit(1);
  const ids = JSON.parse(a.questionIds) as string[];
  return m.practice.finishExam(
    attemptId,
    userId,
    ids.map((qid, i) => ({ questionId: qid, answer: { optionIds: [`${qid}-${pick(i)}`] } })),
  );
}

describe("диагностика", () => {
  it("20 заданий по 2 на раздел; пройденная диагностика не открывается снова", async () => {
    const id = await m.plan.startDiagnostic(FREE);
    expect(id).toBeTruthy();
    const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, id!)).limit(1);
    expect(a.mode).toBe("diagnostic");
    expect(JSON.parse(a.questionIds)).toHaveLength(20);

    // Открытую не создаём второй раз
    expect(await m.plan.startDiagnostic(FREE)).toBe(id);

    // До сдачи верность не раскрывается: ни одного feedback, таймера нет
    const before = await m.practice.getAttemptView(id!, FREE, "ru");
    expect(before?.deadlineAt).toBeNull();
    expect(before?.questions.every((q) => q.feedback === null)).toBe(true);

    // Поштучно диагностика не принимает: верность не раскрывается до сдачи
    const [dq] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, id!)).limit(1);
    const firstQ = (JSON.parse(dq.questionIds) as string[])[0];
    expect(await m.practice.submitAnswer(id!, FREE, firstQ, { optionIds: [`${firstQ}-a`] }, "ru")).toMatchObject({ ok: false, error: "exam_mode" });
    // Сдача пачкой; дневной лимит бесплатного уровня диагностика не тратит
    expect((await submitDiagnostic(id!, FREE)).ok).toBe(true);
    const after = await m.practice.getAttemptView(id!, FREE, "ru");
    expect(after?.questions.every((q) => q.feedback !== null)).toBe(true);

    const plan = await m.plan.readPlan(FREE, "math");
    expect(plan?.diagnosticDoneAt).not.toBeNull();
    expect(await m.plan.startDiagnostic(FREE)).toBeNull();
  });

  it("итог: 10 разделов, 3 слабые темы, верных ответов 10 из 20", async () => {
    const [a] = await m.db.select().from(m.schema.attempts).where(and(eq(m.schema.attempts.userId, FREE), eq(m.schema.attempts.mode, "diagnostic"))).limit(1);
    const res = await m.plan.diagnosticResult(FREE, a.id);
    expect(res?.finished).toBe(true);
    expect(res?.sections).toHaveLength(10);
    expect(res?.weak).toHaveLength(3);
    expect(res?.sections.reduce((s, x) => s + x.correct, 0)).toBe(10);
    expect(res!.score).toBeGreaterThanOrEqual(0);
    expect(res!.score).toBeLessThanOrEqual(50);
  });

  it("итог чужой диагностики не показываем", async () => {
    const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.userId, FREE)).limit(1);
    expect(await m.plan.diagnosticResult(PRO, a.id)).toBeNull();
  });

  it("после диагностики прогноз уже есть (20 ответов), событие записано", async () => {
    const state = await m.plan.planState(FREE, "math");
    expect(state.diagnostic).toBe("done");
    expect(state.forecast.ready).toBe(true);
    const events = await m.db.select().from(m.schema.events).where(and(eq(m.schema.events.userId, FREE), eq(m.schema.events.name, "diagnostic_done")));
    expect(events).toHaveLength(1);
  });

  it("пропуск: статус skipped, диагностики больше нет", async () => {
    await m.plan.skipDiagnostic(SKIP);
    const state = await m.plan.planState(SKIP, "math");
    expect(state.diagnostic).toBe("skipped");
    expect(await m.plan.startDiagnostic(SKIP)).toBeNull();
  });
});

describe("план до ЕНТ и задание дня", () => {
  it("дата ЕНТ по Алматы: через 30 дней — сохраняем; сегодня — нет", async () => {
    const examDate = dayAdd(today(), 30);
    expect(await m.plan.savePlanDates(FREE, "math", { examDate, targetScore: 35 })).toBeNull();
    expect(await m.plan.savePlanDates(FREE, "math", { examDate: today(), targetScore: 35 })).toBe("date");
    expect(await m.plan.savePlanDates(FREE, "math", { examDate, targetScore: 60 })).toBe("target");
    const state = await m.plan.planState(FREE, "math");
    expect(state.daysLeft).toBe(30);
    expect(state.targetScore).toBe(35);
  });

  it("задание дня: 10 заданий; повторный вызов в тот же день — то же задание", async () => {
    const first = await m.plan.startDailyTask(FREE, "math");
    expect(first?.completed).toBe(false);
    const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, first!.attemptId)).limit(1);
    expect(a.mode).toBe("plan");
    expect(JSON.parse(a.questionIds)).toHaveLength(10);
    const again = await m.plan.startDailyTask(FREE, "math");
    expect(again?.attemptId).toBe(first!.attemptId);
  });

  it("без даты ЕНТ задание не выдаём", async () => {
    expect(await m.plan.startDailyTask(SKIP, "math")).toBeNull();
  });

  it("закрытая попытка — отметка выполнения: день закрыт, серия 1, событие записано", async () => {
    const day = await m.plan.startDailyTask(FREE, "math");
    await answerAll(day!.attemptId, FREE);
    const state = await m.plan.planState(FREE, "math");
    expect(state.today?.completed).toBe(true);
    expect(state.streak).toBe(1);
    const again = await m.plan.startDailyTask(FREE, "math");
    expect(again?.completed).toBe(true);
    const events = await m.db.select().from(m.schema.events).where(and(eq(m.schema.events.userId, FREE), eq(m.schema.events.name, "plan_day_done")));
    expect(events).toHaveLength(1);
  });

  it("серия из двух дней подряд; разрыв сбрасывает", async () => {
    expect(await m.plan.savePlanDates(PRO, "math", { examDate: dayAdd(today(), 60), targetScore: 40 })).toBeNull();
    const day1 = await m.plan.startDailyTask(PRO, "math");
    await answerAll(day1!.attemptId, PRO, () => "a");
    const tomorrow = Date.now() + DAY;
    // Следующий день: задание выдаётся по дате дня, а не по часам
    const day2 = await m.plan.startDailyTask(PRO, "math", tomorrow);
    expect(day2?.attemptId).not.toBe(day1!.attemptId);
    await answerAll(day2!.attemptId, PRO, () => "a");
    expect((await m.plan.planState(PRO, "math", tomorrow)).streak).toBe(2);
    // Через два дня без выполнения серия обрывается
    const later = Date.now() + 3 * DAY;
    expect((await m.plan.planState(PRO, "math", later)).streak).toBe(0);
  });

  it("сегодня ещё не сделано — серия не сбрасывается", async () => {
    const dayAfterTomorrow = Date.now() + 2 * DAY;
    expect((await m.plan.planState(PRO, "math", dayAfterTomorrow)).streak).toBe(2);
  });
});

describe("частые ошибки и тренировка по типу", () => {
  it("ошибки с ловушкой «знак» попадают в профиль", async () => {
    const traps = await m.traps.myMistakeTraps(FREE);
    expect(traps.find((t) => t.trap === "sign")?.count).toBeGreaterThan(0);
  });

  it("тренировка по типу: все задания содержат вариант этой ловушки", async () => {
    const id = await m.traps.startTrapTraining(FREE, "sign");
    expect(id).toBeTruthy();
    const [a] = await m.db.select().from(m.schema.attempts).where(eq(m.schema.attempts.id, id!)).limit(1);
    expect(a.mode).toBe("trap");
    expect(a.trap).toBe("sign");
    const ids = JSON.parse(a.questionIds) as string[];
    expect(ids.length).toBeGreaterThan(0);
    for (const qid of ids) {
      const opts = await m.db.select().from(m.schema.options).where(eq(m.schema.options.questionId, qid));
      expect(opts.some((o) => o.trap === "sign")).toBe(true);
    }
  });

  it("ловушки, которых в банке нет, тренировки не дают", async () => {
    expect(await m.traps.startTrapTraining(FREE, "formula")).toBeNull();
  });
});
