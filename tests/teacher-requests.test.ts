import { describe, expect, it } from "vitest";
import { formulas } from "../src/lib/reference-data";
import {
  buildFormulaQueue,
  canReviewCard,
  cardsLeftToday,
  nextFormulaState,
  pickQuizTerms,
  quizOptions,
  QUIZ_OPTIONS,
  QUIZ_SIZE,
  type QuizTerm,
} from "../src/lib/formula-rules";
import { formatCountdown, percentCorrect, pickSprintTasks, sprintActive, sprintEnd, studentSprintState, summarizeSprint, SPRINT_MS, SPRINT_TASKS } from "../src/lib/sprint-rules";
import { FREE_FORMULA_CARDS_PER_DAY, formulaCardLimit } from "../src/lib/plans";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 4, 6); // 11:00 по Алматы

describe("тренажёр формул: интервалы (те же, что у повтора ошибок)", () => {
  it("знаю подряд идёт по лестнице 1 → 3 → 7 → 16 → 35 дней", () => {
    let state = nextFormulaState(null, true, NOW); // новая карточка: первый ответ «знаю»
    expect(state).toEqual({ box: 1, dueAt: NOW + 1 * DAY });
    state = nextFormulaState(state, true, NOW);
    expect(state).toEqual({ box: 2, dueAt: NOW + 3 * DAY });
    state = nextFormulaState(state, true, NOW);
    expect(state).toEqual({ box: 3, dueAt: NOW + 7 * DAY });
    state = nextFormulaState(state, true, NOW);
    expect(state).toEqual({ box: 4, dueAt: NOW + 16 * DAY });
    state = nextFormulaState(state, true, NOW);
    expect(state).toEqual({ box: 5, dueAt: NOW + 35 * DAY });
  });

  it("после пятой коробки «знаю» не выходит за 35 дней", () => {
    const top = { box: 5, dueAt: NOW + 35 * DAY };
    expect(nextFormulaState(top, true, NOW)).toEqual({ box: 5, dueAt: NOW + 35 * DAY });
  });

  it("«не знаю» возвращает карточку в первую коробку — завтра", () => {
    expect(nextFormulaState({ box: 4, dueAt: NOW }, false, NOW)).toEqual({ box: 1, dueAt: NOW + DAY });
  });

  it("новая карточка с «не знаю» тоже попадает в первую коробку", () => {
    expect(nextFormulaState(null, false, NOW)).toEqual({ box: 1, dueAt: NOW + DAY });
  });
});

describe("тренажёр формул: очередь и лимит", () => {
  it("сначала просроченные, потом новые; лимит обрезает очередь", () => {
    expect(buildFormulaQueue(["a", "b"], ["c", "d"], null)).toEqual(["a", "b", "c", "d"]);
    expect(buildFormulaQueue(["a", "b"], ["c", "d"], 3)).toEqual(["a", "b", "c"]);
    expect(buildFormulaQueue([], ["c"], 0)).toEqual([]);
  });

  it("бесплатный уровень — 10 карточек в день, с тарифом лимита нет", () => {
    expect(FREE_FORMULA_CARDS_PER_DAY).toBe(10);
    expect(formulaCardLimit("free")).toBe(10);
    expect(formulaCardLimit("starter")).toBeNull();
    expect(formulaCardLimit("pro")).toBeNull();
    expect(formulaCardLimit("vip")).toBeNull();
    expect(formulaCardLimit("staff")).toBeNull();
  });

  it("остаток лимита считается от карточек за день", () => {
    expect(cardsLeftToday(10, 4)).toBe(6);
    expect(cardsLeftToday(10, 12)).toBe(0);
    expect(cardsLeftToday(null, 99)).toBeNull();
  });

  it("карточка, открытая сегодня, второй раз лимит не тратит", () => {
    expect(canReviewCard(10, 10, true)).toBe(true);
    expect(canReviewCard(10, 10, false)).toBe(false);
    expect(canReviewCard(10, 9, false)).toBe(true);
    expect(canReviewCard(null, 50, false)).toBe(true);
  });
});

describe("мини-тест «выбери верную формулу»", () => {
  const terms: QuizTerm[] = formulas.terms.map((t) => ({ id: t.id, branch: t.branch, def: t.defRu, confuse: t.confuse }));

  it("в тесте 5 разных терминов, порядок задаёт seed", () => {
    const ids = terms.map((t) => t.id);
    const a = pickQuizTerms(ids, "quiz-1");
    expect(a).toHaveLength(QUIZ_SIZE);
    expect(new Set(a).size).toBe(QUIZ_SIZE);
    expect(pickQuizTerms(ids, "quiz-1")).toEqual(a);
  });

  it("у каждого вопроса 4 варианта: верный среди них, без дубликатов формул", () => {
    for (const term of terms) {
      const options = quizOptions(term, terms, `seed:${term.id}`);
      expect(options).toHaveLength(QUIZ_OPTIONS);
      expect(options).toContain(term.id);
      expect(new Set(options).size).toBe(QUIZ_OPTIONS);
      const defs = options.map((id) => terms.find((t) => t.id === id)!.def);
      expect(new Set(defs).size).toBe(QUIZ_OPTIONS);
    }
  });

  it("сначала в варианты попадают термины, с которыми верный путают", () => {
    const vieta = terms.find((t) => t.id === "f-vieta")!;
    const options = quizOptions(vieta, terms, "seed-vieta");
    expect(options).toContain("f-discriminant");
  });

  it("формула-дубликат верной в варианты не попадает", () => {
    const dup = [...terms, { id: "f-copy", branch: "algebra", def: terms[0]!.def, confuse: [] }];
    const options = quizOptions(terms[0]!, dup, "seed-dup");
    expect(options).not.toContain("f-copy");
  });

  it("в контенте у всех формул есть пример и текст формулы, а id уникальны", () => {
    const ids = formulas.terms.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of formulas.terms) {
      expect(t.exampleRu.length).toBeGreaterThan(0);
      expect(t.exampleKz.length).toBeGreaterThan(0);
      expect(t.situationRu.length).toBeGreaterThan(0);
      expect(t.situationKz.length).toBeGreaterThan(0);
    }
  });
});

describe("пятиминутка: таймер и подсчёт", () => {
  it("длится 5 минут и заканчивается раньше, если куратор завершил", () => {
    expect(SPRINT_MS).toBe(5 * 60 * 1000);
    const endsAt = NOW + SPRINT_MS;
    expect(sprintEnd({ endsAt, endedAt: null })).toBe(endsAt);
    expect(sprintEnd({ endsAt, endedAt: NOW + 60_000 })).toBe(NOW + 60_000);
    expect(sprintActive({ endsAt, endedAt: null }, NOW + SPRINT_MS - 1)).toBe(true);
    expect(sprintActive({ endsAt, endedAt: null }, NOW + SPRINT_MS)).toBe(false);
    expect(sprintActive({ endsAt, endedAt: NOW + 1000 }, NOW + 2000)).toBe(false);
  });

  it("задания — пять из пула, без повторов", () => {
    const pool = Array.from({ length: 12 }, (_, i) => `q${i}`);
    const picked = pickSprintTasks(pool, "sprint-x");
    expect(picked).toHaveLength(SPRINT_TASKS);
    expect(new Set(picked).size).toBe(SPRINT_TASKS);
    expect(pickSprintTasks(pool, "sprint-x")).toEqual(picked);
  });

  it("процент верных считается от ответивших; никто не ответил — null", () => {
    expect(percentCorrect(2, 3)).toBe(67);
    expect(percentCorrect(0, 0)).toBeNull();
    expect(percentCorrect(4, 4)).toBe(100);
  });

  it("состояние ученика: не начал / решает / закончил", () => {
    expect(studentSprintState(0, 5)).toBe("not_started");
    expect(studentSprintState(3, 5)).toBe("solving");
    expect(studentSprintState(5, 5)).toBe("done");
  });

  it("сводка: сколько верных у каждого и % верных по каждому заданию", () => {
    const facts = [
      { userId: "a", questionId: "q1", isCorrect: true },
      { userId: "a", questionId: "q2", isCorrect: false },
      { userId: "b", questionId: "q1", isCorrect: false },
      { userId: "b", questionId: "q2", isCorrect: true },
      { userId: "b", questionId: "q3", isCorrect: true },
    ];
    const s = summarizeSprint(["a", "b", "c"], ["q1", "q2", "q3", "q4", "q5"], facts, 5);
    expect(s.students).toEqual([
      { userId: "a", answered: 2, correct: 1, state: "solving" },
      { userId: "b", answered: 3, correct: 2, state: "solving" },
      { userId: "c", answered: 0, correct: 0, state: "not_started" },
    ]);
    const byTask = Object.fromEntries(s.tasks.map((t) => [t.questionId, t]));
    expect(byTask.q1).toMatchObject({ answered: 2, correct: 1, percent: 50 });
    expect(byTask.q2).toMatchObject({ answered: 2, correct: 1, percent: 50 });
    expect(byTask.q3).toMatchObject({ answered: 1, correct: 1, percent: 100 });
    expect(byTask.q4).toMatchObject({ answered: 0, correct: 0, percent: null });
  });

  it("таймер показывается как мм:сс и не уходит в минус", () => {
    expect(formatCountdown(SPRINT_MS)).toBe("05:00");
    expect(formatCountdown(299_000)).toBe("04:59");
    expect(formatCountdown(61_000)).toBe("01:01");
    expect(formatCountdown(-5)).toBe("00:00");
  });
});
