import { execSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { questionSchema } from "@/lib/content-schema";

vi.mock("server-only", () => ({}));

type Mods = {
  db: typeof import("../src/lib/db").db;
  schema: typeof import("../src/lib/db").schema;
  practice: typeof import("../src/lib/practice");
  buildOptionRows: typeof import("../src/lib/option-rows").buildOptionRows;
};

let m: Mods;
const USER = "u-match";
const fixture = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "fixtures", "ent-examples.json"), "utf8"));
const matchingDef = fixture.questions.find((q: { id: string }) => q.id === "ex-match-trig");

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-match-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  execSync("npx drizzle-kit push --force", { stdio: "pipe", env: { ...process.env }, cwd: path.resolve(import.meta.dirname, "..") });
  const db = (await import("../src/lib/db")).db;
  const schema = (await import("../src/lib/db")).schema;
  const practice = await import("../src/lib/practice");
  const buildOptionRows = (await import("../src/lib/option-rows")).buildOptionRows;
  m = { db, schema, practice, buildOptionRows };

  const now = new Date();
  await db.insert(schema.subjects).values({ id: "math", nameRu: "Математика", nameKz: "Математика", sortOrder: 1 });
  await db.insert(schema.topics).values({ id: "trig", subjectId: "math", sectionRu: "Тр", sectionKz: "Тр", nameRu: "Тр", nameKz: "Тр", sortOrder: 1 });
  await db.insert(schema.users).values({ id: USER, createdAt: now, role: "student" });
  // Пробник — функция тарифа starter и выше: тесту нужен платный ученик
  await db.insert(schema.subscriptions).values({ id: "sub-matching-user", userId: USER, plan: "pro", startsAt: now, endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), source: "manual", createdAt: now });

  const parsed = questionSchema.parse({ ...matchingDef, status: "published", verifiedAt: "2026-01-01" });
  await db.insert(schema.questions).values({
    id: parsed.id,
    topicId: parsed.topic,
    type: parsed.type,
    difficulty: parsed.difficulty,
    contextId: null,
    stimulusRu: null,
    stimulusKz: null,
    promptRu: parsed.prompt.ru,
    promptKz: null,
    explanationRu: parsed.explanation.ru,
    explanationKz: null,
    sourceTitle: parsed.source.title,
    verifiedAt: parsed.verifiedAt ?? null,
    reviewNote: null,
    status: "published",
    updatedAt: now.toISOString(),
  });
  const rows = buildOptionRows(parsed, [], () => crypto.randomUUID());
  await db.insert(schema.options).values(rows);
});

/** Левые строки в порядке sortOrder и их верные правые (из БД, как при проверке) */
async function pairsFromDb() {
  const { db, schema } = m;
  const rows = await db.select().from(schema.options).where(eq(schema.options.questionId, "ex-match-trig"));
  const lefts = rows.filter((r) => r.pairRole === "left").sort((a, b) => a.sortOrder - b.sortOrder);
  const rights = rows.filter((r) => r.pairRole === "right");
  return { lefts, rights, correct: Object.fromEntries(lefts.map((l) => [l.id, l.matchOf!])) };
}

describe("соответствие: показ, ответ и проверка на сервере", () => {
  it("до ответа в представлении нет верных пар и отметок правильности", async () => {
    const { practice } = m;
    const id = (await practice.createAttempt(USER, { mode: "topic", topicId: "trig" }))!;
    const view = (await practice.getAttemptView(id, USER, "ru"))!;
    const q = view.questions[0];
    expect(q.type).toBe("matching");
    expect(q.left).toHaveLength(2);
    expect(q.right).toHaveLength(5); // 2 верных + 3 лишних
    expect(q.feedback).toBeNull();
    const json = JSON.stringify(view);
    expect(json).not.toMatch(/isCorrect|matchOf|pairRole|correctPairs|correctIds/);
  });

  it("неверные пары — 0 баллов и верные пары появляются только после ответа", async () => {
    const { practice } = m;
    const { lefts, correct } = await pairsFromDb();
    const id = (await practice.createAttempt(USER, { mode: "topic", topicId: "trig" }))!;
    // Каждой строке даём верный ответ соседней строки: все пары неверные, правые не повторяются
    const verdicts = lefts.map((l) => correct[l.id]);
    const wrong: Record<string, string> = {};
    lefts.forEach((l, i) => (wrong[l.id] = verdicts[(i + 1) % verdicts.length]));

    const res = await practice.submitAnswer(id, USER, "ex-match-trig", { pairs: wrong }, "ru");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.feedback).toMatchObject({ points: 0, maxPoints: 2, isCorrect: false });
    expect(res.feedback.correctPairs).toEqual(correct);
    expect(res.feedback.selectedPairs).toEqual(wrong);
  });

  it("верные пары — 2 балла; повторный ответ отклоняется", async () => {
    const { practice } = m;
    const { correct } = await pairsFromDb();
    const id = (await practice.createAttempt(USER, { mode: "topic", topicId: "trig" }))!;
    const ok = await practice.submitAnswer(id, USER, "ex-match-trig", { pairs: correct }, "ru");
    expect(ok.ok && ok.feedback).toMatchObject({ points: 2, isCorrect: true });
    const again = await practice.submitAnswer(id, USER, "ex-match-trig", { pairs: correct }, "ru");
    expect(again).toMatchObject({ ok: false, error: "already_answered" });
  });

  it("чужие строки или повтор правой части отклоняются как bad_options", async () => {
    const { practice } = m;
    const { lefts, rights } = await pairsFromDb();
    const id = (await practice.createAttempt(USER, { mode: "topic", topicId: "trig" }))!;
    const foreign = { [lefts[0].id]: crypto.randomUUID() };
    expect(await practice.submitAnswer(id, USER, "ex-match-trig", { pairs: foreign }, "ru")).toMatchObject({ ok: false, error: "bad_options" });
    const dup = { [lefts[0].id]: rights[0].id, [lefts[1].id]: rights[0].id };
    expect(await practice.submitAnswer(id, USER, "ex-match-trig", { pairs: dup }, "ru")).toMatchObject({ ok: false, error: "bad_options" });
  });

  it("пробник: ответы не проверяются по одному, пары принимаются пачкой через finish", async () => {
    const { practice } = m;
    const { correct } = await pairsFromDb();
    const id = (await practice.createAttempt(USER, { mode: "exam", subjectId: "math" }))!;
    expect(id).not.toBeNull();
    expect(await practice.submitAnswer(id, USER, "ex-match-trig", { pairs: correct }, "ru")).toMatchObject({ ok: false, error: "exam_mode" });
    const fin = await practice.finishExam(id, USER, [{ questionId: "ex-match-trig", answer: { pairs: correct } }]);
    expect(fin.ok).toBe(true);
    const view = (await practice.getAttemptView(id, USER, "ru"))!;
    expect(view.questions[0].feedback).toMatchObject({ points: 2 });
  });
});

describe("состав пробника и админка", () => {
  it("в банке одно соответствие — отчёт перечисляет, чего не хватает", async () => {
    const { practice } = m;
    const report = await practice.examCompositionReport("math");
    expect(report.ok).toBe(false);
    if (report.ok) return;
    const text = report.shortfall.join(" | ");
    expect(text).toMatch(/контекст/);
    expect(text).toMatch(/matching: нужно 5, в банке 1/);
  });

  it("блоки пробника: задания одной группы контекста идут подряд", () => {
    const pool = [
      { id: "s1", type: "single" as const, difficulty: 1 as const },
      { id: "c1", type: "single" as const, difficulty: 1 as const, contextId: "ctx" },
      { id: "s2", type: "single" as const, difficulty: 2 as const },
      { id: "c2", type: "single" as const, difficulty: 1 as const, contextId: "ctx" },
    ];
    const out = m.practice.blocksForExam(["s1", "c1", "s2", "c2"], pool, "seed");
    expect(out).toHaveLength(4);
    expect(Math.abs(out.indexOf("c1") - out.indexOf("c2"))).toBe(1);
  });
});
