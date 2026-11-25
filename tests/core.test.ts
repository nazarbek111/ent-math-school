import { describe, it, expect } from "vitest";
import { scoreAnswer } from "@/lib/scoring";
import { nextReviewState, BOX_INTERVAL_DAYS } from "@/lib/srs";
import { seededShuffle } from "@/lib/shuffle";
import { topicMastery } from "@/lib/mastery";

const DAY = 86_400_000;

describe("scoreAnswer", () => {
  it("single: верный ответ = 1 балл", () => {
    expect(scoreAnswer("single", ["a"], ["a"])).toMatchObject({ points: 1, maxPoints: 1, isCorrect: true });
  });
  it("single: неверный или два выбора = 0", () => {
    expect(scoreAnswer("single", ["a"], ["b"]).points).toBe(0);
    expect(scoreAnswer("single", ["a"], ["a", "b"]).points).toBe(0);
  });
  it("multiple: без ошибок = 2", () => {
    expect(scoreAnswer("multiple", ["a", "b"], ["b", "a"])).toMatchObject({ points: 2, isCorrect: true });
  });
  it("multiple: одна ошибка (пропуск) = 1", () => {
    expect(scoreAnswer("multiple", ["a", "b", "c"], ["a", "b"])).toMatchObject({ points: 1, isCorrect: false, mistakes: 1 });
  });
  it("multiple: одна ошибка (лишний) = 1", () => {
    expect(scoreAnswer("multiple", ["a", "b"], ["a", "b", "x"]).points).toBe(1);
  });
  it("multiple: две ошибки = 0, пустой ответ = 0", () => {
    expect(scoreAnswer("multiple", ["a", "b"], ["a", "x", "y"]).points).toBe(0);
    expect(scoreAnswer("multiple", ["a"], []).points).toBe(0);
  });
});

describe("nextReviewState", () => {
  const now = 1_000_000;
  it("верно с первого раза — не добавляем", () => {
    expect(nextReviewState(null, true, now)).toBeNull();
  });
  it("ошибка — коробка 1, завтра", () => {
    expect(nextReviewState({ box: 4, dueAt: 0 }, false, now)).toEqual({ box: 1, dueAt: now + DAY });
  });
  it("верно при повторении — интервал растёт и упирается в максимум", () => {
    expect(nextReviewState({ box: 1, dueAt: 0 }, true, now)).toEqual({ box: 2, dueAt: now + BOX_INTERVAL_DAYS[1] * DAY });
    expect(nextReviewState({ box: 5, dueAt: 0 }, true, now)?.box).toBe(5);
  });
});

describe("seededShuffle", () => {
  it("детерминированный и не теряет элементы", () => {
    const a = seededShuffle([1, 2, 3, 4, 5], "seed");
    expect(seededShuffle([1, 2, 3, 4, 5], "seed")).toEqual(a);
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("topicMastery", () => {
  it("меньше 3 ответов — тема новая", () => {
    expect(topicMastery(10, [false, false]).level).toBe("new");
  });
  it("слабая / нормальная / сильная", () => {
    expect(topicMastery(10, [true, false, false]).level).toBe("weak");
    expect(topicMastery(10, [true, true, false]).level).toBe("ok");
    expect(topicMastery(10, [true, true, true]).level).toBe("strong");
  });
});

import { dayKey, streak, heatmap } from "@/lib/activity";

describe("activity", () => {
  it("день считается по Алматы: 23:30 UTC — уже следующий день", () => {
    const utc2330 = Date.UTC(2026, 9, 25, 23, 30);
    const utc1000 = Date.UTC(2026, 9, 25, 10, 0);
    expect(dayKey(utc2330)).toBe(dayKey(utc1000) + 1);
  });
  it("серия не рвётся, если сегодня ещё не занимался", () => {
    expect(streak(new Set([9, 8, 7]), 10)).toBe(3);
    expect(streak(new Set([10, 9, 7]), 10)).toBe(2);
    expect(streak(new Set([7]), 10)).toBe(0);
  });
  it("тепловая карта: 7 дней в колонке, понедельник первым, будущее помечено", () => {
    const today = dayKey(Date.UTC(2026, 9, 25, 12)); // воскресенье по Алматы
    const cols = heatmap(new Map([[today, 12]]), today, 4);
    expect(cols).toHaveLength(4);
    expect(cols[3]).toHaveLength(7);
    expect(cols[3][6]).toMatchObject({ day: today, level: 3, isFuture: false });
    const wed = dayKey(Date.UTC(2026, 9, 21, 12));
    const cols2 = heatmap(new Map(), wed, 1);
    expect(cols2[0][2].day).toBe(wed);
    expect(cols2[0][3].isFuture).toBe(true);
  });
});

import { plural, P_DAYS_STREAK } from "@/lib/i18n";

describe("plural", () => {
  it("русские формы", () => {
    expect([1, 2, 5, 11, 21, 22, 25, 112].map((n) => plural("ru", n, P_DAYS_STREAK))).toEqual([
      "день подряд", "дня подряд", "дней подряд", "дней подряд", "день подряд", "дня подряд", "дней подряд", "дней подряд",
    ]);
  });
  it("казахский не меняется", () => {
    expect(plural("kz", 5, P_DAYS_STREAK)).toBe("күн қатарынан");
  });
});
