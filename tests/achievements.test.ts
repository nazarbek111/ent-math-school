import { describe, expect, it } from "vitest";
import { achievements } from "@/lib/achievements";

const zero = { totalAnswered: 0, totalCorrect: 0, streak: 0, diagnosticDone: false, examsFinished: 0, bestProfileExam: null };
const byId = (list: ReturnType<typeof achievements>) => Object.fromEntries(list.map((a) => [a.id, a]));

describe("достижения — только по реальным данным", () => {
  it("новичок: ничего не открыто, прогресс ноль", () => {
    expect(achievements(zero).every((a) => !a.unlocked && a.progress === 0)).toBe(true);
  });
  it("счётчики открываются ровно на пороге, прогресс до порога", () => {
    const a = byId(achievements({ ...zero, totalAnswered: 100, totalCorrect: 60 }));
    expect(a.first.unlocked && a.ten.unlocked && a.hundred.unlocked).toBe(true);
    expect(a.fiveHundred.unlocked).toBe(false);
    expect(a.fiveHundred.progress).toBeCloseTo(0.2);
    expect(a.fiveHundred.have).toBe(100);
  });
  it("серия, входной тест, пробники", () => {
    const a = byId(achievements({ ...zero, streak: 7, diagnosticDone: true, examsFinished: 2, bestProfileExam: 41 }));
    expect([a.streak3.unlocked, a.streak7.unlocked, a.streak30.unlocked]).toEqual([true, true, false]);
    expect(a.diagnostic.unlocked && a.firstExam.unlocked && a.exam40.unlocked).toBe(true);
  });
  it("снайпер: нужна и точность 80%+, и 50 ответов", () => {
    expect(byId(achievements({ ...zero, totalAnswered: 20, totalCorrect: 20 })).sniper.unlocked).toBe(false);
    expect(byId(achievements({ ...zero, totalAnswered: 60, totalCorrect: 45 })).sniper.unlocked).toBe(false);
    expect(byId(achievements({ ...zero, totalAnswered: 60, totalCorrect: 50 })).sniper.unlocked).toBe(true);
  });
});
