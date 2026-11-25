import { describe, expect, it } from "vitest";
import { loadContent } from "../scripts/load-content";
import { lessonsSchema } from "@/lib/content-schema";
import { TOPIC_MIGRATION } from "@/lib/topic-migration";
import lessonsJson from "../content/lessons.json";
import { composeProfileExam } from "@/lib/ent-exam-spec";

const files = loadContent();
const math = files.find((f) => f.subject.id === "math")!;
const literacy = files.find((f) => f.subject.id === "literacy")!;

const PROFILE_TOPICS = [
  "num",
  "equations",
  "systems-eq",
  "inequalities",
  "systems-ineq",
  "sequences",
  "modeling-analysis",
  "planimetry",
  "stereometry",
  "vectors-space",
];

describe("профиль по спецификации НЦТ", () => {
  it("10 тем — по 10 разделам спецификации, в том же порядке", () => {
    expect(math.topics.map((t) => t.id)).toEqual(PROFILE_TOPICS);
  });

  it("вероятности в профиле нет: тема переехала в грамотность", () => {
    expect(math.questions.some((q) => q.topic === "prob" || q.topic === "lit-tables-probability")).toBe(false);
    expect(math.topics.some((t) => t.id === "prob")).toBe(false);
  });

  it("у одиночных заданий ровно 4 варианта", () => {
    const bad = math.questions.filter((q) => q.type === "single" && q.options.length !== 4).map((q) => q.id);
    expect(bad).toEqual([]);
  });

  it("верный вариант не всегда первый (порядок перемешан)", () => {
    const firstCorrect = math.questions.filter((q) => q.type === "single" && q.options[0].correct).length;
    const singles = math.questions.filter((q) => q.type === "single").length;
    expect(firstCorrect).toBeLessThan(singles / 2);
  });

  it("множественный выбор: 6 вариантов, верных от 1 до 3 (правило ЕНТ)", () => {
    for (const q of math.questions.filter((x) => x.type === "multiple")) {
      const n = q.options.filter((o) => o.correct).length;
      expect(q.options).toHaveLength(6);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(3);
    }
  });

  it("группы контекста: ровно по 5 заданий", () => {
    const groups = new Map<string, number>();
    for (const q of math.questions) if (q.contextId) groups.set(q.contextId, (groups.get(q.contextId) ?? 0) + 1);
    for (const [id, n] of groups) expect([id, n]).toEqual([id, 5]);
    expect(groups.size).toBeGreaterThanOrEqual(3);
  });

  it("банка хватает на 3 полных пробника без повторов", () => {
    let pool = math.questions.map((q) => ({ id: q.id, type: q.type, difficulty: q.difficulty as 1 | 2 | 3, contextId: q.contextId ?? null }));
    const used = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const r = composeProfileExam(pool);
      expect(r.ok, JSON.stringify(r)).toBe(true);
      if (!r.ok) return;
      expect(r.ids).toHaveLength(40);
      for (const id of r.ids) {
        expect(used.has(id)).toBe(false);
        used.add(id);
      }
      pool = pool.filter((x) => !used.has(x.id));
    }
  });

  it("все задания профиля ссылаются на темы своего предмета", () => {
    for (const q of math.questions) expect(PROFILE_TOPICS).toContain(q.topic);
  });

  it("миграция покрывает все старые темы профиля и грамотности", () => {
    const newIds = new Set([...PROFILE_TOPICS, ...literacy.topics.map((t) => t.id)]);
    for (const target of Object.values(TOPIC_MIGRATION)) expect(newIds).toContain(target);
  });
});

describe("математическая грамотность", () => {
  it("предмет literacy: 10 тем по спецификации, вероятность — тема 05", () => {
    expect(literacy.subject.id).toBe("literacy");
    expect(literacy.topics).toHaveLength(10);
    expect(literacy.topics.find((t) => t.id === "lit-tables-probability")?.nameRu).toMatch(/вероятност/);
    // Банк: 6 вариантов по 10 заданий; все темы спецификации покрыты
    expect(literacy.questions).toHaveLength(60);
    const used = new Set(literacy.questions.map((q) => q.topic));
    expect([...used].sort()).toEqual(literacy.topics.map((t) => t.id).sort());
  });
});

describe("уроки после переноса тем", () => {
  const lessons = lessonsSchema.parse(lessonsJson).lessons;
  const topicIds = new Set([...PROFILE_TOPICS, ...literacy.topics.map((t) => t.id)]);

  it("каждый урок привязан к существующей теме", () => {
    for (const l of lessons) expect(topicIds).toContain(l.topic);
  });

  it("два урока одной темы слиты: в теории есть пример второго урока", () => {
    const num = lessons.find((l) => l.topic === "num")!;
    // alg-exp-log (3 абзаца) + trig (3) + пример trig как абзац
    expect(num.theory).toHaveLength(7);
    expect(num.theory[6].ru.startsWith("Пример.")).toBe(true);
    expect(num.formulas).toEqual(expect.arrayContaining(["f-pow", "f-log", "f-trig-main"]));
    expect(num.minutes).toBe(19);

    const mod = lessons.find((l) => l.topic === "modeling-analysis")!;
    expect(mod.theory).toHaveLength(7);
    expect(mod.minutes).toBe(16);
  });

  it("каждая тема профиля имеет урок (пустые разделы — с уроками)", () => {
    const withLesson = new Set(lessons.map((l) => l.topic));
    for (const t of PROFILE_TOPICS) expect(withLesson.has(t)).toBe(true);
  });
});
