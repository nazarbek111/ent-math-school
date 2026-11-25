import { describe, expect, it } from "vitest";
import { loadContent } from "../scripts/load-content";
import { lessonsSchema } from "@/lib/content-schema";
import { TOPIC_MIGRATION } from "@/lib/topic-migration";
import lessonsJson from "../content/lessons.json";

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

  it("множественный выбор: верных меньше половины вариантов (иначе угадывается)", () => {
    for (const q of math.questions.filter((x) => x.type === "multiple")) {
      const n = q.options.filter((o) => o.correct).length;
      expect(n / q.options.length).toBeLessThan(0.5);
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
    expect(literacy.questions.every((q) => q.topic === "lit-tables-probability")).toBe(true);
    expect(literacy.questions).toHaveLength(5);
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

  it("уроки без своей темы в банке отсутствуют: темы без урока не показываются в курсе", () => {
    const withLesson = new Set(lessons.map((l) => l.topic));
    expect(withLesson.has("systems-eq")).toBe(false);
    expect(withLesson.has("vectors-space")).toBe(false);
  });
});
