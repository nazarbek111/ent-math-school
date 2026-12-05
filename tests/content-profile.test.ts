import { describe, expect, it } from "vitest";
import { loadContent, subjectContent } from "../scripts/load-content";
import { lessonsSchema } from "@/lib/content-schema";
import { TOPIC_MIGRATION } from "@/lib/topic-migration";
import lessonsJson from "../content/lessons.json";
import { composeProfileExam } from "@/lib/ent-exam-spec";

// Предмет — из всех его файлов (ручной набор + банк), как в БД после сида
const files = loadContent();
const math = subjectContent(files, "math");
const literacy = subjectContent(files, "literacy");

const PROFILE_TOPICS = [
  "radicals",
  "powers",
  "trig-basics",
  "alg-transform",
  "eq-basic",
  "eq-trig-irr",
  "eq-exp-log",
  "sys-linear",
  "sys-other",
  "ineq-basic",
  "sys-ineq",
  "progressions",
  "analysis-modeling",
  "planimetry-basic",
  "planimetry-metric",
  "stereo-basic",
  "stereo-metric",
  "vectors-space",
];

describe("профиль по спецификации НЦТ", () => {
  it("18 тем спецификации (01–18) по 10 разделам, в порядке спецификации", () => {
    expect(math.topics.map((t) => t.id)).toEqual(PROFILE_TOPICS);
    expect(new Set(math.topics.map((t) => t.sectionRu)).size).toBe(10);
  });

  it("каждая тема профиля содержит не меньше 4 задач (для «проверь себя» нужно 3)", () => {
    for (const id of PROFILE_TOPICS) {
      const n = math.questions.filter((q) => q.topic === id).length;
      expect([id, n >= 4]).toEqual([id, true]);
    }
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

  it("полные пробники без повторов: 7; ограничивают множественный выбор (37 задач) и соответствия (38), по 5 на пробник", () => {
    let pool = math.questions.map((q) => ({ id: q.id, type: q.type, difficulty: q.difficulty as 1 | 2 | 3, contextId: q.contextId ?? null }));
    const used = new Set<string>();
    let n = 0;
    for (;;) {
      const r = composeProfileExam(pool);
      if (!r.ok) {
        expect(r.shortfall.join(" ")).toMatch(/multiple: нужно 5/);
        break;
      }
      expect(r.ids).toHaveLength(40);
      for (const id of r.ids) {
        expect(used.has(id)).toBe(false);
        used.add(id);
      }
      pool = pool.filter((x) => !used.has(x.id));
      n++;
    }
    expect(n).toBe(7);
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
    // Банк: ручной набор 60 + генератор 320; все темы спецификации покрыты
    expect(literacy.questions).toHaveLength(380);
    const used = new Set(literacy.questions.map((q) => q.topic));
    expect([...used].sort()).toEqual(literacy.topics.map((t) => t.id).sort());
  });
});

describe("микроуроки: одна тема спецификации — один урок", () => {
  const lessons = lessonsSchema.parse(lessonsJson).lessons;
  const topicIds = new Set([...PROFILE_TOPICS, ...literacy.topics.map((t) => t.id)]);
  const byId = new Map([...math.questions, ...literacy.questions].map((q) => [q.id, q] as const));

  it("28 уроков: по одному на каждую тему профиля (18) и грамотности (10)", () => {
    expect(lessons.map((l) => l.topic).sort()).toEqual([...topicIds].sort());
  });

  it("структура: теория, 2–3 примера с шагами, типичная ошибка, «проверь себя» из 3 задач этой темы", () => {
    for (const l of lessons) {
      expect(topicIds).toContain(l.topic);
      expect(l.examples.length).toBeGreaterThanOrEqual(2);
      expect(l.examples.length).toBeLessThanOrEqual(3);
      expect(l.mistakes.length).toBeGreaterThanOrEqual(1);
      expect(l.selfCheck).toHaveLength(3);
      for (const id of l.selfCheck) expect(byId.get(id)?.topic).toBe(l.topic);
    }
  });

  it("в каждом примере есть шаг с типичной ошибкой (красная ручка)", () => {
    for (const l of lessons) for (const ex of l.examples) expect(ex.steps.some((s) => s.mistake)).toBe(true);
  });

  it("порядок курса: профиль по спецификации, затем грамотность", () => {
    expect(lessons.slice(0, 18).map((l) => l.topic)).toEqual(PROFILE_TOPICS);
  });
});
