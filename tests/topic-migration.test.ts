import { freshSchemaDb } from "./support/schema-template";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Mods = {
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
  migrate: typeof import("../src/lib/topic-migration").migrateTopicRefs;
};

let m: Mods;
const T1 = new Date("2026-03-01T10:00:00Z");
const T2 = new Date("2026-04-01T10:00:00Z");

beforeAll(async () => {
  // Отдельная временная база: local.db не трогаем
  const dir = mkdtempSync(path.join(tmpdir(), "ent-topics-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  freshSchemaDb(process.env.DATABASE_URL!.replace(/^file:/, ""));
  const db = (await import("../src/lib/db")).db;
  const schema = (await import("../src/lib/db")).schema;
  const migrate = (await import("../src/lib/topic-migration")).migrateTopicRefs;
  m = { db, schema, migrate };

  const { subjects, topics, users, attempts, lessonProgress, homework, questions, sprints, reminders } = schema;
  await db.insert(subjects).values([
    { id: "math", nameRu: "Математика", nameKz: "Математика", sortOrder: 1 },
    { id: "literacy", nameRu: "Грамотность", nameKz: "Сауаттылық", sortOrder: 2 },
  ]);
  // Старые темы (как были) и новые (как после db:seed)
  const topicRow = (id: string, subjectId: string) => ({ id, subjectId, sectionRu: "Раздел", sectionKz: "Бөлім", nameRu: id, nameKz: id, sortOrder: 0 });
  await db.insert(topics).values([
    topicRow("alg-exp-log", "math"),
    topicRow("trig", "math"),
    topicRow("prob", "math"),
    topicRow("num", "math"),
    topicRow("equations", "math"),
    topicRow("inequalities", "math"),
    topicRow("sequences", "math"),
    topicRow("modeling-analysis", "math"),
    topicRow("planimetry", "math"),
    topicRow("stereometry", "math"),
    topicRow("calc-derivative", "math"),
    topicRow("calc-integral", "math"),
    topicRow("eq-exp-log", "math"),
    topicRow("trig-basics", "math"),
    topicRow("analysis-modeling", "math"),
    topicRow("radicals", "math"),
    topicRow("eq-basic", "math"),
    topicRow("sys-linear", "math"),
    topicRow("ineq-basic", "math"),
    topicRow("sys-ineq", "math"),
    topicRow("progressions", "math"),
    topicRow("planimetry-metric", "math"),
    topicRow("stereo-metric", "math"),
    topicRow("lit-tables-probability", "literacy"),
  ]);
  await db.insert(users).values([
    { id: "u1", createdAt: T1, role: "student" },
    { id: "u2", createdAt: T1, role: "student" },
    { id: "c1", createdAt: T1, role: "curator" },
  ]);
  await db.insert(attempts).values([
    { id: "a-trig", userId: "u1", subjectId: "math", topicId: "trig", mode: "topic", questionIds: "[]", startedAt: T1 },
    { id: "a-prob", userId: "u1", subjectId: "math", topicId: "prob", mode: "topic", questionIds: "[]", startedAt: T1 },
    { id: "a-mixed", userId: "u2", subjectId: "math", topicId: null, mode: "mixed", questionIds: "[]", startedAt: T1 },
  ]);
  // Два старых урока сливаются в один: у u1 раньше прочитан calc-derivative, позже calc-integral
  await db.insert(lessonProgress).values([
    { userId: "u1", topicId: "calc-integral", readAt: T2 },
    { userId: "u1", topicId: "calc-derivative", readAt: T1 },
    { userId: "u2", topicId: "prob", readAt: T2 },
  ]);
  await db.insert(homework).values({ id: "h1", curatorId: "c1", topicId: "prob", dueAt: T2, createdAt: T1, allStudents: true });
  // Спринт куратора ссылается на тему (внешний ключ) и напоминание о домашке тоже хранит тему
  await db.insert(sprints).values({ id: "sp1", curatorId: "c1", topicId: "num", questionIds: "[]", startedAt: T1, endsAt: T2 });
  await db.insert(reminders).values({ id: "r1", userId: "u1", kind: "homework_24h", refId: "h1", topicId: "equations", title: "Домашка", eventAt: T2, createdAt: T1 });
  await db.insert(questions).values({
    id: "q-prob",
    topicId: "prob",
    type: "single",
    promptRu: "Вероятность",
    explanationRu: "Разбор",
    sourceTitle: "Тест",
    status: "draft",
    updatedAt: T1.toISOString(),
  });
});

describe("migrateTopicRefs", () => {
  it("переносит попытки, прогресс, домашки и вопросы на новые темы", async () => {
    const report = await m.migrate();
    expect(report.attempts).toBe(2);
    expect(report.homework).toBe(1);
    expect(report.questions).toBe(1);
    expect(report.sprints).toBe(1);
    expect(report.reminders).toBe(1);
    const { db, schema } = m;

    const [sp] = await db.select().from(schema.sprints).where(eq(schema.sprints.id, "sp1"));
    expect(sp.topicId).toBe("radicals");
    const [rem] = await db.select().from(schema.reminders).where(eq(schema.reminders.id, "r1"));
    expect(rem.topicId).toBe("eq-basic");

    const [aTrig] = await db.select().from(schema.attempts).where(eq(schema.attempts.id, "a-trig"));
    expect(aTrig).toMatchObject({ topicId: "trig-basics", subjectId: "math" });

    // prob уехал в «Математическую грамотность»: попытка получает предмет литературы
    const [aProb] = await db.select().from(schema.attempts).where(eq(schema.attempts.id, "a-prob"));
    expect(aProb).toMatchObject({ topicId: "lit-tables-probability", subjectId: "literacy" });

    // Смешанная попытка без темы не трогается
    const [aMixed] = await db.select().from(schema.attempts).where(eq(schema.attempts.id, "a-mixed"));
    expect(aMixed).toMatchObject({ topicId: null, subjectId: "math" });

    const [hw] = await db.select().from(schema.homework).where(eq(schema.homework.id, "h1"));
    expect(hw.topicId).toBe("lit-tables-probability");

    const [q] = await db.select().from(schema.questions).where(eq(schema.questions.id, "q-prob"));
    expect(q.topicId).toBe("lit-tables-probability");
  });

  it("сливает прогресс по урокам: одна строка, остаётся самая ранняя дата", async () => {
    const { db, schema } = m;
    const rows = await db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, "u1"));
    expect(rows).toHaveLength(1);
    expect(rows[0].topicId).toBe("analysis-modeling");
    expect(rows[0].readAt.getTime()).toBe(T1.getTime());

    const u2 = await db.select().from(schema.lessonProgress).where(eq(schema.lessonProgress.userId, "u2"));
    expect(u2.map((r) => r.topicId)).toEqual(["lit-tables-probability"]);
  });

  it("удаляет старые строки тем после переноса ссылок", async () => {
    const { db, schema } = m;
    const left = await db.select({ id: schema.topics.id }).from(schema.topics);
    const ids = left.map((t) => t.id);
    for (const old of ["alg-exp-log", "trig", "prob", "calc-derivative", "calc-integral"]) expect(ids).not.toContain(old);
    expect(ids).toContain("trig-basics");
    expect(ids).toContain("lit-tables-probability");
  });

  it("повторный запуск ничего не меняет", async () => {
    const again = await m.migrate();
    expect(again).toEqual({ attempts: 0, homework: 0, questions: 0, lessonRows: 0, sprints: 0, reminders: 0, removedTopics: [] });
  });

  it("без новых тем в БД — понятная ошибка, а не порча данных", async () => {
    await expect(m.migrate({ trig: "нет-такой-темы" })).rejects.toThrow(/Нет новых тем в БД/);
  });
});
