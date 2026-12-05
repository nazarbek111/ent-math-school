import { describe, expect, it } from "vitest";
import { loadContent, subjectContent } from "../scripts/load-content";
import { composeLiteracyExam, examConfig, type PoolItem } from "@/lib/ent-exam-spec";

/** Пул из n заданий каждого уровня, одиночные */
function pool(a: number, b: number, c: number): PoolItem[] {
  const out: PoolItem[] = [];
  const add = (difficulty: 1 | 2 | 3, n: number) => {
    for (let i = 0; i < n; i++) out.push({ id: `d${difficulty}-${i}`, type: "single", difficulty });
  };
  add(1, a);
  add(2, b);
  add(3, c);
  return out;
}

describe("пробник грамотности: состав по спецификации", () => {
  it("10 заданий: 5 базовых, 3 средних, 2 высоких", () => {
    const r = composeLiteracyExam(pool(6, 4, 3));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.ids).toHaveLength(10);
    expect(r.difficultyCounts).toEqual({ 1: 5, 2: 3, 3: 2 });
    expect(new Set(r.ids).size).toBe(10);
  });

  it("не хватает высокого уровня — пробник не собирается, видна нехватка", () => {
    const r = composeLiteracyExam(pool(9, 9, 1));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.shortfall.join(" ")).toMatch(/сложность 3: нужно 2, в банке 1/);
  });

  it("контекстные и множественные задания в грамотность не берутся", () => {
    const p: PoolItem[] = pool(5, 3, 2).map((it) => ({ ...it, type: "multiple" as const }));
    expect(composeLiteracyExam(p).ok).toBe(false);
  });

  it("настройки предметов: профиль 40 из 50, грамотность 10 из 10, неизвестный — как профиль", () => {
    expect(examConfig("math")).toMatchObject({ size: 40, max: 50 });
    expect(examConfig("literacy")).toMatchObject({ size: 10, max: 10 });
    expect(examConfig("other")).toMatchObject({ size: 40, max: 50 });
  });
});

describe("банк грамотности", () => {
  // Ручной набор (60) и генератор (320) — один предмет
  const literacy = subjectContent(loadContent(), "literacy");

  it("380 заданий: уровни 184 / 136 / 60", () => {
    expect(literacy.questions).toHaveLength(380);
    const byLevel = [1, 2, 3].map((d) => literacy.questions.filter((q) => q.difficulty === d).length);
    expect(byLevel).toEqual([184, 136, 60]);
  });

  it("полные пробники без повторов: по 10 заданий, уровни 5 / 3 / 2; уровня 3 хватает на 30", () => {
    let left: PoolItem[] = literacy.questions.map((q) => ({ id: q.id, type: q.type, difficulty: q.difficulty as 1 | 2 | 3 }));
    const used = new Set<string>();
    let n = 0;
    for (;;) {
      const r = composeLiteracyExam(left);
      if (!r.ok) break;
      expect(r.ids).toHaveLength(10);
      expect(r.difficultyCounts).toEqual({ 1: 5, 2: 3, 3: 2 });
      for (const id of r.ids) {
        expect(used.has(id)).toBe(false);
        used.add(id);
      }
      left = left.filter((x) => !used.has(x.id));
      n++;
    }
    expect(n).toBe(30);
  });

  it("все задания одиночные, с четырьмя вариантами и одним верным", () => {
    for (const q of literacy.questions) {
      expect(q.type).toBe("single");
      expect(q.options).toHaveLength(4);
      expect(q.options.filter((o) => o.correct)).toHaveLength(1);
    }
  });

  it("каждое задание имеет казахский текст и пометку для переводчика", () => {
    for (const q of literacy.questions) {
      expect(q.prompt.kz).toBeTruthy();
      // ручной набор: «проверить переводчиком»; генератор: «…казахский текст (учитель, переводчик)»
      expect(q.reviewNote).toMatch(/переводчик/);
      expect(q.status).toBe("draft");
    }
  });
});
