import { freshSchemaDb } from "./support/schema-template";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { and, eq } from "drizzle-orm";
import { formulas } from "../src/lib/reference-data";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Mods = {
  trainer: typeof import("../src/lib/formula-trainer");
  sprint: typeof import("../src/lib/sprint");
  report: typeof import("../scripts/report-lib");
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
};

let m: Mods;
let url = "";
const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
/** 4 декабря 2026, 11:00 по Алматы */
const NOW = Date.UTC(2026, 11, 4, 6);

const C = "b1000000-0000-4000-8000-000000000001"; // куратор
const PRO = "b1000000-0000-4000-8000-000000000002"; // ученик на Pro
const NOPRO = "b1000000-0000-4000-8000-000000000003"; // ученик той же группы без тарифа
const FREE = "b1000000-0000-4000-8000-000000000004"; // ученик без куратора, без тарифа
const TOPIC = "t-sprint";
const FEW_TOPIC = "t-few";
const Q = ["q-1", "q-2", "q-3", "q-4", "q-5", "q-6"];

const who = (id: string, registered = true) => ({ id, registered });
const ctx = (id: string, role: string, curatorId: string | null) => ({ id, role, curatorId });

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-teacher-"));
  url = `file:${path.join(dir, "test.db")}`;
  process.env.DATABASE_URL = url;
  freshSchemaDb(process.env.DATABASE_URL!.replace(/^file:/, ""));
  const { db, schema } = await import("../src/lib/db");
  m = {
    trainer: await import("../src/lib/formula-trainer"),
    sprint: await import("../src/lib/sprint"),
    report: await import("../scripts/report-lib"),
    db,
    schema,
  };
  const s = m.schema;
  await db.insert(s.users).values([
    { id: C, createdAt: new Date(NOW), name: "Куратор", role: "curator", curatorCode: "TEACH-AAAAA" },
    { id: PRO, createdAt: new Date(NOW), name: "Про", role: "student", curatorId: C },
    { id: NOPRO, createdAt: new Date(NOW), name: "Без тарифа", role: "student", curatorId: C },
    { id: FREE, createdAt: new Date(NOW), name: "Свободный", role: "student" },
  ]);
  await db.insert(s.subscriptions).values({
    id: "sub-pro",
    userId: PRO,
    plan: "pro",
    startsAt: new Date(NOW - DAY),
    endsAt: new Date(NOW + 30 * DAY),
    source: "manual",
    createdAt: new Date(NOW),
  });
  await db.insert(s.subjects).values({ id: "math", nameRu: "Математика", nameKz: "Математика", sortOrder: 0 });
  await db.insert(s.topics).values([
    { id: TOPIC, subjectId: "math", sectionRu: "Раздел", sectionKz: "Бөлім", nameRu: "Тема пятиминутки", nameKz: "Тақырып", sortOrder: 0 },
    { id: FEW_TOPIC, subjectId: "math", sectionRu: "Раздел", sectionKz: "Бөлім", nameRu: "Мало заданий", nameKz: "Аз", sortOrder: 1 },
  ]);
  // Шесть заданий одиночного выбора: первый вариант верный
  for (const [i, qid] of Q.entries()) {
    await db.insert(s.questions).values({
      id: qid,
      topicId: TOPIC,
      type: "single",
      difficulty: 2,
      promptRu: `Задание ${i + 1}`,
      promptKz: `Тапсырма ${i + 1}`,
      explanationRu: `Разбор ${i + 1}`,
      explanationKz: `Талдау ${i + 1}`,
      sourceTitle: "Тест",
      status: "published",
      updatedAt: "2026-12-01",
    });
    await db.insert(s.options).values(
      [0, 1, 2, 3].map((k) => ({ id: `${qid}-o${k}`, questionId: qid, textRu: `Вариант ${k}`, textKz: `Нұсқа ${k}`, isCorrect: k === 0, sortOrder: k })),
    );
  }
  await db.insert(s.questions).values({
    id: "q-few",
    topicId: FEW_TOPIC,
    type: "single",
    difficulty: 2,
    promptRu: "Одно",
    explanationRu: "Разбор",
    sourceTitle: "Тест",
    status: "published",
    updatedAt: "2026-12-01",
  });
}, 120_000);

describe("тренажёр формул", () => {
  it("бесплатный уровень: 10 карточек в день, одиннадцатая — отказ; повтор открытой карточки лимит не тратит", async () => {
    const ids = formulas.terms.map((t) => t.id);
    for (const termId of ids.slice(0, 10)) expect(await m.trainer.recordFormulaReview(who(FREE), termId, true, NOW)).toEqual({ ok: true });
    expect(await m.trainer.recordFormulaReview(who(FREE), ids[10]!, true, NOW)).toEqual({ ok: false, error: "daily_limit" });
    expect(await m.trainer.recordFormulaReview(who(FREE), ids[0]!, false, NOW + MIN)).toEqual({ ok: true });

    const session = await m.trainer.trainerSession(who(FREE), "ru", NOW + MIN);
    expect(session.limit).toBe(10);
    expect(session.reviewedToday).toBe(10);
    expect(session.left).toBe(0);
    expect(session.queueLength).toBe(0);
  });

  it("неизвестный термин отклоняем", async () => {
    expect(await m.trainer.recordFormulaReview(who(PRO), "f-нет", true, NOW)).toEqual({ ok: false, error: "unknown_term" });
  });

  it("интервалы в базе: «знаю» на новой карточке — через день, затем через 3 дня; «не знаю» — снова через день", async () => {
    const termId = formulas.terms[0]!.id;
    await m.trainer.recordFormulaReview(who(PRO), termId, true, NOW);
    const [first] = await m.db.select().from(m.schema.formulaReviewItems).where(and(eq(m.schema.formulaReviewItems.userId, PRO), eq(m.schema.formulaReviewItems.termId, termId)));
    expect(first!.box).toBe(1);
    expect(first!.dueAt.getTime()).toBe(NOW + DAY);

    await m.trainer.recordFormulaReview(who(PRO), termId, true, NOW + DAY);
    const [second] = await m.db.select().from(m.schema.formulaReviewItems).where(and(eq(m.schema.formulaReviewItems.userId, PRO), eq(m.schema.formulaReviewItems.termId, termId)));
    expect(second!.box).toBe(2);
    expect(second!.dueAt.getTime()).toBe(NOW + DAY + 3 * DAY);

    await m.trainer.recordFormulaReview(who(PRO), termId, false, NOW + 4 * DAY);
    const [reset] = await m.db.select().from(m.schema.formulaReviewItems).where(and(eq(m.schema.formulaReviewItems.userId, PRO), eq(m.schema.formulaReviewItems.termId, termId)));
    expect(reset!.box).toBe(1);
    expect(reset!.dueAt.getTime()).toBe(NOW + 4 * DAY + DAY);
  });

  it("с тарифом лимита нет, просроченные идут первыми", async () => {
    const ids = formulas.terms.map((t) => t.id);
    // Срок первой карточки (box 1 после «не знаю») — NOW + 5 дней; на шестой день она просрочена
    const session = await m.trainer.trainerSession(who(PRO), "ru", NOW + 6 * DAY);
    expect(session.limit).toBeNull();
    expect(session.left).toBeNull();
    // Первая карточка — просроченная (ids[0]); остальные — новые, в порядке справочника
    expect(session.cards[0]!.termId).toBe(ids[0]);
    expect(session.queueLength).toBe(ids.length);
  });
});

describe("мини-тест «выбери верную формулу»", () => {
  it("вопросы без правильных ответов; ответ проверяется на сервере; повтор и чужой тест отклоняются", async () => {
    const id = await m.trainer.startQuiz(who(PRO), NOW);
    const view = await m.trainer.quizView(id, who(PRO), "ru");
    expect(view).not.toBeNull();
    expect(view!.total).toBe(5);
    for (const q of view!.questions) {
      expect(q.options).toHaveLength(4);
      expect(q.feedback).toBeNull();
    }
    // Ни id терминов, ни отметки «верно» в ответе сервера до ответа нет
    expect(JSON.stringify(view)).not.toMatch(/"termId"|"correct":true/);

    const [row] = await m.db.select().from(m.schema.formulaQuizzes).where(eq(m.schema.formulaQuizzes.id, id));
    const items = JSON.parse(row!.items) as { termId: string; options: string[] }[];
    const right0 = items[0]!.options.indexOf(items[0]!.termId);
    const wrong0 = (right0 + 1) % 4;

    const bad = await m.trainer.answerQuiz(id, who(PRO), 0, wrong0, "ru", NOW);
    expect(bad).toMatchObject({ ok: true, correct: false });
    expect(bad.ok && bad.correctText.length > 0).toBe(true);
    expect(await m.trainer.answerQuiz(id, who(PRO), 0, right0, "ru", NOW)).toEqual({ ok: false, error: "already_answered" });
    expect(await m.trainer.answerQuiz(id, who(PRO), 1, 9, "ru", NOW)).toEqual({ ok: false, error: "bad_option" });

    const right1 = items[1]!.options.indexOf(items[1]!.termId);
    expect(await m.trainer.answerQuiz(id, who(PRO), 1, right1, "ru", NOW)).toMatchObject({ ok: true, correct: true });

    const after = await m.trainer.quizView(id, who(PRO), "ru");
    expect(after).toMatchObject({ answered: 2, correct: 1 });
    expect(await m.trainer.quizView(id, who(FREE), "ru")).toBeNull();
  });
});

describe("пятиминутка", () => {
  let sprintId = "";
  let t1 = "";
  let outside = "";

  it("запуск: тема с меньше чем 5 заданиями не годится; одновременно — одна пятиминутка", async () => {
    expect(await m.sprint.createSprint(C, FEW_TOPIC, NOW)).toEqual({ ok: false, error: "few" });
    const made = await m.sprint.createSprint(C, TOPIC, NOW);
    expect(made.ok).toBe(true);
    if (!made.ok) throw new Error("не создалась");
    sprintId = made.id;
    expect(await m.sprint.createSprint(C, TOPIC, NOW + MIN)).toEqual({ ok: false, error: "active" });

    const [row] = await m.db.select().from(m.schema.sprints).where(eq(m.schema.sprints.id, sprintId));
    expect(row!.endsAt.getTime()).toBe(NOW + 5 * MIN);
    expect(JSON.parse(row!.questionIds)).toHaveLength(5);
  });

  it("ученик без Pro и чужой ученик не видят и не отвечают; ученик Pro видит задания без верных ответов", async () => {
    expect(await m.sprint.sprintForStudent(sprintId, ctx(NOPRO, "student", C), "ru", NOW + MIN)).toEqual({ ok: false, error: "plan_required" });
    expect(await m.sprint.sprintForStudent(sprintId, ctx(FREE, "student", null), "ru", NOW + MIN)).toEqual({ ok: false, error: "forbidden" });

    const res = await m.sprint.sprintForStudent(sprintId, ctx(PRO, "student", C), "ru", NOW + MIN);
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error("нет вида");
    expect(res.view.active).toBe(true);
    expect(res.view.correct).toBeNull();
    expect(res.view.tasks).toHaveLength(5);
    for (const t of res.view.tasks) {
      expect(t.feedback).toBeNull();
      expect(t.options.length).toBe(4);
      expect(t.answered).toBe(false);
    }
  });

  it("ответы: проверка на сервере, без вердикта, повтор и неверный формат отклоняются, без тарифа — нельзя", async () => {
    const p = ctx(PRO, "student", C);
    const first = await m.sprint.sprintForStudent(sprintId, p, "ru", NOW + MIN);
    if (!first.ok) throw new Error("нет вида");
    const [a, b, c] = first.view.tasks;
    t1 = a!.id;
    const t2 = b!;
    const t3 = c!;
    const inSprint = (await m.db.select().from(m.schema.sprints).where(eq(m.schema.sprints.id, sprintId)))[0]!;
    outside = Q.find((q) => !(JSON.parse(inSprint.questionIds) as string[]).includes(q))!;
    const r1 = await m.sprint.answerSprint(sprintId, p, t1, { optionIds: [`${t1}-o0`] }, NOW + MIN);
    expect(r1).toEqual({ ok: true, answered: 1, total: 5, finished: false });
    expect(await m.sprint.answerSprint(sprintId, p, t2.id, { optionIds: [`${t2.id}-o3`] }, NOW + 2 * MIN)).toMatchObject({ ok: true, answered: 2 });
    expect(await m.sprint.answerSprint(sprintId, p, t1, { optionIds: [`${t1}-o1`] }, NOW + 2 * MIN)).toEqual({ ok: false, error: "already_answered" });
    expect(await m.sprint.answerSprint(sprintId, p, t3.id, { optionIds: ["чужой"] }, NOW + 2 * MIN)).toEqual({ ok: false, error: "bad_options" });
    expect(await m.sprint.answerSprint(sprintId, p, t3.id, { pairs: { a: "b" } }, NOW + 2 * MIN)).toEqual({ ok: false, error: "bad_options" });
    expect(await m.sprint.answerSprint(sprintId, p, outside, { optionIds: [`${outside}-o0`] }, NOW + 2 * MIN)).toEqual({ ok: false, error: "not_in_sprint" });
    expect(await m.sprint.answerSprint(sprintId, ctx(NOPRO, "student", C), t1, { optionIds: [`${t1}-o0`] }, NOW + MIN)).toEqual({
      ok: false,
      error: "plan_required",
    });

    const mid = await m.sprint.sprintForStudent(sprintId, p, "ru", NOW + 2 * MIN);
    if (!mid.ok) throw new Error("нет вида");
    expect(mid.view.answered).toBe(2);
    expect(mid.view.tasks[0]!.answered).toBe(true);
    expect(mid.view.tasks[0]!.feedback).toBeNull();
  });

  it("куратор видит кто решает, верных и % по заданиям; чужим — не отдаём", async () => {
    const mon = await m.sprint.sprintForCurator(C, sprintId, "ru", NOW + 2 * MIN);
    expect(mon).not.toBeNull();
    const byId = Object.fromEntries(mon!.students.map((s) => [s.id, s]));
    expect(byId[PRO]).toMatchObject({ answered: 2, correct: 1, state: "solving" });
    expect(byId[NOPRO]).toMatchObject({ answered: 0, correct: 0, state: "not_started" });
    expect(mon!.tasks[0]).toMatchObject({ n: 1, answered: 1, correct: 1, percent: 100 });
    expect(mon!.tasks[1]).toMatchObject({ n: 2, answered: 1, correct: 0, percent: 0 });
    expect(mon!.active).toBe(true);
    expect(await m.sprint.sprintForCurator(PRO, sprintId, "ru", NOW + 2 * MIN)).toBeNull();
  });

  it("после таймера ответы закрыты; итог и разбор — только после конца", async () => {
    const afterTimer = NOW + 5 * MIN + 1000;
    expect(await m.sprint.answerSprint(sprintId, ctx(PRO, "student", C), t1, { optionIds: [`${t1}-o0`] }, afterTimer)).toEqual({ ok: false, error: "ended" });
    const view = await m.sprint.sprintForStudent(sprintId, ctx(PRO, "student", C), "ru", afterTimer);
    if (!view.ok) throw new Error("нет вида");
    expect(view.view.active).toBe(false);
    expect(view.view.correct).toBe(1);
    const first = view.view.tasks[0]!;
    expect(first.id).toBe(t1);
    expect(first.feedback).toMatchObject({ isCorrect: true, correctIds: [`${t1}-o0`] });
    expect(first.feedback!.explanation.startsWith("Разбор")).toBe(true);
  });

  it("куратор завершает досрочно; после этого пятиминутки нет и можно запускать новую", async () => {
    const early = NOW + 10 * MIN;
    const other = await m.sprint.createSprint(C, TOPIC, early);
    expect(other.ok).toBe(true);
    if (!other.ok) throw new Error("не создалась");
    expect(await m.sprint.endSprint(C, other.id, early + MIN)).toBe(true);
    expect(await m.sprint.endSprint(C, other.id, early + 2 * MIN)).toBe(false);
    expect(await m.sprint.activeSprintOf(C, early + 2 * MIN)).toBeNull();
    expect(await m.sprint.createSprint(C, TOPIC, early + 3 * MIN)).toMatchObject({ ok: true });
  });
});

describe("отчёт: новые функции — только счётчики", () => {
  it("формулы, мини-тест и пятиминутка попадают в отчёт; свойства событий — из белого списка", async () => {
    const client = createClient({ url });
    const report = await m.report.buildReport(client, 1, NOW + 60 * MIN);
    client.close();
    expect(report.features.formulaCards.reviews).toBeGreaterThan(0);
    expect(report.features.formulaCards.known.base).toBe(report.features.formulaCards.reviews);
    const formula = report.features.quizzes.find((q) => q.kind === "formula")!;
    expect(formula).toMatchObject({ started: 1, answered: 2, correct: 1 });
    const sprint = report.features.quizzes.find((q) => q.kind === "sprint")!;
    expect(sprint).toMatchObject({ started: 1, answered: 2, correct: 1 });
    expect(m.report.formatReport(report)).toContain("Новые функции");

    const rows = await m.db.select().from(m.schema.events);
    for (const r of rows.filter((e) => ["formula_reviewed", "quiz_started", "quiz_answered"].includes(e.name))) {
      const keys = Object.keys(JSON.parse(r.props));
      expect(keys.every((k) => ["known", "kind", "correct"].includes(k))).toBe(true);
    }
  });
});
