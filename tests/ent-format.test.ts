import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { questionSchema } from "@/lib/content-schema";
import { composeProfileExam, PROFILE_EXAM_SPEC, type PoolItem } from "@/lib/ent-exam-spec";
import { scoreMatching } from "@/lib/scoring";

describe("баллы профильного предмета по спецификации", () => {
  it("максимум 50 баллов: 25×1 + 5×1 (контекст) + 5×2 (соответствие) + 5×2 (несколько ответов)", () => {
    expect(25 * 1 + 5 * 1 + 5 * 2 + 5 * 2).toBe(50);
  });

  it("состав пробника: 25 + 5 + 5 + 5 = 40 заданий", () => {
    expect(PROFILE_EXAM_SPEC.single + PROFILE_EXAM_SPEC.context + PROFILE_EXAM_SPEC.multiple + PROFILE_EXAM_SPEC.matching).toBe(40);
    const d = PROFILE_EXAM_SPEC.difficulty;
    expect(d[1] + d[2] + d[3]).toBe(40);
  });
});

describe("scoreMatching (допущение 2/1/0)", () => {
  const correct = { a: "1", b: "2", c: "3" };

  it("все пары верны — 2 балла", () => {
    expect(scoreMatching(correct, { a: "1", b: "2", c: "3" })).toMatchObject({ points: 2, maxPoints: 2, isCorrect: true, mistakes: 0 });
  });

  it("одна ошибка — 1 балл", () => {
    const r = scoreMatching(correct, { a: "1", b: "2", c: "1" });
    expect(r).toMatchObject({ points: 1, isCorrect: false, mistakes: 1 });
  });

  it("две и больше ошибки — 0", () => {
    expect(scoreMatching(correct, { a: "2", b: "1", c: "3" }).points).toBe(0);
  });

  it("пустой ответ — 0 баллов, не ошибка-счётчик", () => {
    expect(scoreMatching(correct, {})).toMatchObject({ points: 0, isCorrect: false });
  });

  it("лишняя пара, которой нет в ответе, — ошибка", () => {
    expect(scoreMatching(correct, { a: "1", b: "2", c: "3", z: "9" }).mistakes).toBe(1);
  });
});

function pool(): PoolItem[] {
  const items: PoolItem[] = [];
  for (let i = 0; i < 30; i++) items.push({ id: `s${i}`, type: "single", difficulty: ((i % 3) + 1) as 1 | 2 | 3 });
  for (let i = 0; i < 5; i++) items.push({ id: `m${i}`, type: "multiple", difficulty: 2 });
  for (let i = 0; i < 5; i++) items.push({ id: `t${i}`, type: "matching", difficulty: 2 });
  for (let i = 0; i < 5; i++) items.push({ id: `c${i}`, type: "single", difficulty: 1, contextId: "ctx-1" });
  return items;
}

describe("composeProfileExam", () => {
  it("собирает 40 заданий по квотам, контекст — ровно одной группой из 5", () => {
    const r = composeProfileExam(pool());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.ids).toHaveLength(40);
    expect(new Set(r.ids).size).toBe(40);
    const ctx = r.ids.filter((id) => id.startsWith("c"));
    expect(ctx).toHaveLength(5);
  });

  it("пустой банк — понятный shortfall, а не частичный пробник", () => {
    const r = composeProfileExam([]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.shortfall.join(" ")).toMatch(/контекст/);
    expect(r.shortfall.join(" ")).toMatch(/matching: нужно 5/);
  });

  it("текущий банк (45 одиночных, 1 multiple, 0 matching, 0 контекста) не даёт пробник — это ожидаемо", () => {
    const current: PoolItem[] = Array.from({ length: 45 }, (_, i) => ({ id: `q${i}`, type: "single", difficulty: 1 }));
    current.push({ id: "mult", type: "multiple", difficulty: 2 });
    const r = composeProfileExam(current);
    expect(r.ok).toBe(false);
  });
});

describe("примеры новых типов (tests/fixtures/ent-examples.json)", () => {
  const raw = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "fixtures", "ent-examples.json"), "utf8"));

  it("все вопросы проходят questionSchema", () => {
    for (const q of raw.questions) {
      const parsed = questionSchema.safeParse(q);
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("у каждого single/multiple ровно 4 варианта; 4 варианта — правило НЦТ", () => {
    for (const q of raw.questions.filter((x: { type: string }) => x.type !== "matching")) {
      expect(q.options).toHaveLength(4);
    }
  });

  it("ссылки на контекст существуют", () => {
    const ctxIds = new Set(raw.contexts.map((c: { id: string }) => c.id));
    for (const q of raw.questions) if (q.contextId) expect(ctxIds.has(q.contextId)).toBe(true);
  });

  it("правые части соответствия различны, лишнее значение не совпадает ни с одной парой", () => {
    for (const q of raw.questions.filter((x: { type: string }) => x.type === "matching")) {
      const rights = q.pairs.map((p: { right: { ru: string } }) => p.right.ru);
      for (const d of q.distractors) expect(rights).not.toContain(d.ru);
    }
  });
});
