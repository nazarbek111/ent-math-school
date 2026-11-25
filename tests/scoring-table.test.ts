import { describe, expect, it } from "vitest";
import { multiPoints, scoreAnswer, scoreMatching } from "@/lib/scoring";

/**
 * Таблица из статьи inbusiness.kz (05.03.2026):
 * https://www.inbusiness.kz/ru/last/zadaniya-s-odnim-ili-neskolkimi-pravilnymi-otvetami-na-ent-chto-delat
 * Строка = (K верных всего, c выбрано верных, w выбрано неверных) → баллы.
 */
describe("multiPoints: каждая строка таблицы", () => {
  // 1 верный (K=1)
  it("K=1: только верный → 2", () => expect(multiPoints(1, 1, 0)).toBe(2));
  it("K=1: верный + 1 неверный → 1", () => expect(multiPoints(1, 1, 1)).toBe(1));
  it("K=1: 2+ неверных → 0", () => expect(multiPoints(1, 0, 2)).toBe(0));

  // 2 верных (K=2)
  it("K=2: оба верных → 2", () => expect(multiPoints(2, 2, 0)).toBe(2));
  it("K=2: один верный → 1", () => expect(multiPoints(2, 1, 0)).toBe(1));
  it("K=2: верный + неверный (1в+1н) → 1", () => expect(multiPoints(2, 1, 1)).toBe(1));
  it("K=2: два верных + неверный (2в+1н) → 1", () => expect(multiPoints(2, 2, 1)).toBe(1));
  it("K=2: 2+ неверных → 0", () => expect(multiPoints(2, 1, 2)).toBe(0));
  it("K=2: 2+ неверных без верных → 0", () => expect(multiPoints(2, 0, 2)).toBe(0));

  // 3 верных (K=3)
  it("K=3: все три → 2", () => expect(multiPoints(3, 3, 0)).toBe(2));
  it("K=3: два верных → 1", () => expect(multiPoints(3, 2, 0)).toBe(1));
  it("K=3: два верных + неверный (2в+1н) → 1", () => expect(multiPoints(3, 2, 1)).toBe(1));
  it("K=3: три верных + неверный (3в+1н) → 1", () => expect(multiPoints(3, 3, 1)).toBe(1));
  it("K=3: только один верный → 0", () => expect(multiPoints(3, 1, 0)).toBe(0));
  it("K=3: один верный + неверный → 0 (тот же пункт «только один верный»)", () => expect(multiPoints(3, 1, 1)).toBe(0));
  it("K=3: 2+ неверных → 0", () => expect(multiPoints(3, 2, 2)).toBe(0));
  it("K=3: 2+ неверных с тремя верными → 0", () => expect(multiPoints(3, 3, 2)).toBe(0));
});

describe("scoreAnswer для multiple (6 вариантов)", () => {
  const correct = ["a", "b"];
  it("оба верных → 2 и isCorrect", () => expect(scoreAnswer("multiple", correct, ["b", "a"])).toMatchObject({ points: 2, isCorrect: true }));
  it("один верный → 1", () => expect(scoreAnswer("multiple", correct, ["a"])).toMatchObject({ points: 1, isCorrect: false }));
  it("два неверных → 0", () => expect(scoreAnswer("multiple", correct, ["x", "y"])).toMatchObject({ points: 0 }));
  it("пустой выбор → 0", () => expect(scoreAnswer("multiple", correct, [])).toMatchObject({ points: 0, isCorrect: false }));
});

describe("scoreMatching: 2 верные пары = два верных ответа", () => {
  const correct = { L1: "R1", L2: "R2" };
  it("обе пары верны → 2", () => expect(scoreMatching(correct, { L1: "R1", L2: "R2" })).toMatchObject({ points: 2, isCorrect: true, mistakes: 0 }));
  it("одна верна, одна неверна (1в+1н) → 1", () => expect(scoreMatching(correct, { L1: "R1", L2: "R9" })).toMatchObject({ points: 1, isCorrect: false }));
  it("обе неверны → 0", () => expect(scoreMatching(correct, { L1: "R2", L2: "R1" })).toMatchObject({ points: 0, isCorrect: false }));
  it("одна верна, вторая не выбрана → 1", () => expect(scoreMatching(correct, { L1: "R1" })).toMatchObject({ points: 1, isCorrect: false }));
  it("пустой ответ → 0", () => expect(scoreMatching(correct, {})).toMatchObject({ points: 0, isCorrect: false }));
});
