import { describe, expect, it } from "vitest";
import {
  almatyDateKey,
  bandOf,
  composeDailyTask,
  composeDiagnostic,
  countTraps,
  dayAdd,
  dayDiff,
  DAILY_SIZE,
  DIAGNOSTIC_SIZE,
  PROFILE_SECTION_ORDER,
  streakDays,
  validatePlanInput,
  weakestTopics,
  weekStartKey,
  type PoolItem,
} from "../src/lib/plan-rules";

const DAY = 24 * 60 * 60 * 1000;

/** Банк: в каждом разделе по 2 задания каждого уровня (достаточно для паттерна диагностики). */
/** У каждого раздела одна тема в тесте: topicId = t:<раздел>. */
const topicOf = (section: string) => `t:${section}`;

function fullPool(): PoolItem[] {
  const out: PoolItem[] = [];
  for (const section of PROFILE_SECTION_ORDER) {
    for (const difficulty of [1, 1, 2, 2, 3, 3]) out.push({ id: `${section}-${out.length}`, topicId: topicOf(section), sectionRu: section, difficulty });
  }
  return out;
}

describe("даты по Алматы", () => {
  it("23:30 UTC — это уже следующий день в Алматы (UTC+5)", () => {
    expect(almatyDateKey(Date.UTC(2026, 11, 4, 19, 30))).toBe("2026-12-05");
    expect(almatyDateKey(Date.UTC(2026, 11, 4, 18, 59))).toBe("2026-12-04");
  });

  it("сдвиг и разница через границу месяца и года", () => {
    expect(dayAdd("2026-12-31", 1)).toBe("2027-01-01");
    expect(dayAdd("2027-01-01", -1)).toBe("2026-12-31");
    expect(dayDiff("2026-12-04", "2027-01-01")).toBe(28);
  });

  it("неделя начинается с понедельника", () => {
    const start = weekStartKey("2026-12-04");
    expect(new Date(`${start}T00:00:00Z`).getUTCDay()).toBe(1);
    expect(dayDiff(start, "2026-12-04")).toBeGreaterThanOrEqual(0);
    expect(dayDiff(start, "2026-12-04")).toBeLessThanOrEqual(6);
  });
});

describe("серия", () => {
  it("сегодня ещё не сделано — серия считается со вчера и не сбрасывается", () => {
    expect(streakDays(["2026-12-03", "2026-12-02"], "2026-12-04")).toBe(2);
  });

  it("сегодня сделано — считаем с сегодня", () => {
    expect(streakDays(["2026-12-04", "2026-12-03"], "2026-12-04")).toBe(2);
  });

  it("разрыв обрывает серию", () => {
    expect(streakDays(["2026-12-04", "2026-12-02"], "2026-12-04")).toBe(1);
    expect(streakDays(["2026-12-01"], "2026-12-04")).toBe(0);
  });
});

describe("дата ЕНТ и цель", () => {
  const today = "2026-12-04";
  it("завтра — можно; сегодня — нельзя; через год — можно; дальше года — нельзя", () => {
    expect(validatePlanInput({ examDate: "2026-12-05", targetScore: 30, max: 50, today })).toBeNull();
    expect(validatePlanInput({ examDate: today, targetScore: 30, max: 50, today })).toBe("date");
    expect(validatePlanInput({ examDate: "2027-12-04", targetScore: 30, max: 50, today })).toBeNull();
    expect(validatePlanInput({ examDate: "2027-12-05", targetScore: 30, max: 50, today })).toBe("date");
  });

  it("несуществующая дата не проходит (раньше проходила из-за NaN)", () => {
    expect(validatePlanInput({ examDate: "2026-13-01", targetScore: 30, max: 50, today })).toBe("date");
    expect(validatePlanInput({ examDate: "2026-1-5", targetScore: 30, max: 50, today })).toBe("date");
  });

  it("цель — целое от 0 до максимума предмета", () => {
    expect(validatePlanInput({ examDate: "2026-12-10", targetScore: 0, max: 50, today })).toBeNull();
    expect(validatePlanInput({ examDate: "2026-12-10", targetScore: 50, max: 50, today })).toBeNull();
    expect(validatePlanInput({ examDate: "2026-12-10", targetScore: 51, max: 50, today })).toBe("target");
    expect(validatePlanInput({ examDate: "2026-12-10", targetScore: -1, max: 50, today })).toBe("target");
    expect(validatePlanInput({ examDate: "2026-12-10", targetScore: 2.5, max: 50, today })).toBe("target");
    // грамотность: максимум 10
    expect(validatePlanInput({ examDate: "2026-12-10", targetScore: 11, max: 10, today })).toBe("target");
  });
});

describe("диагностика: 20 заданий, 2 на раздел, уровни 10/6/4", () => {
  it("по 2 задания на каждый раздел и 50/30/20 по уровням", () => {
    const pool = fullPool();
    const { ids, shortfall } = composeDiagnostic(pool, "seed-1");
    expect(ids).toHaveLength(DIAGNOSTIC_SIZE);
    expect(shortfall).toBe(0);
    const byId = new Map(pool.map((p) => [p.id, p]));
    const picked = ids.map((id) => byId.get(id)!);
    for (const section of PROFILE_SECTION_ORDER) {
      expect(picked.filter((p) => p.sectionRu === section)).toHaveLength(2);
    }
    const levels = [1, 2, 3].map((d) => picked.filter((p) => p.difficulty === d).length);
    expect(levels).toEqual([10, 6, 4]);
  });

  it("один и тот же seed даёт тот же состав, без повторов", () => {
    const a = composeDiagnostic(fullPool(), "seed-2").ids;
    const b = composeDiagnostic(fullPool(), "seed-2").ids;
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(a.length);
  });

  it("если нужного уровня в разделе нет — берём любое и считаем нехватку", () => {
    const pool = fullPool().filter((p) => !(p.sectionRu === "Стереометрия" && p.difficulty === 3));
    const { ids, shortfall } = composeDiagnostic(pool, "seed-3");
    expect(ids).toHaveLength(DIAGNOSTIC_SIZE);
    expect(shortfall).toBeGreaterThan(0);
  });
});

describe("задание на день", () => {
  const pool = fullPool();
  const noAccuracy = Object.fromEntries(PROFILE_SECTION_ORDER.map((s) => [topicOf(s), null]));

  it("10 заданий, без повторов, только из банка", () => {
    const { ids } = composeDailyTask({ pool, topicAccuracy: noAccuracy, mistakeIds: [], answeredIds: new Set(), seed: "d1" });
    expect(ids).toHaveLength(DAILY_SIZE);
    expect(new Set(ids).size).toBe(ids.length);
    const all = new Set(pool.map((p) => p.id));
    expect(ids.every((id) => all.has(id))).toBe(true);
  });

  it("ошибки идут в задание (до 4), даже если их тема сильная", () => {
    const mistakes = [pool[0].id, pool[1].id];
    const accuracy = { ...noAccuracy, [pool[0].topicId]: 0.95 };
    const { ids, mistakes: count } = composeDailyTask({ pool, topicAccuracy: accuracy, mistakeIds: mistakes, answeredIds: new Set(mistakes), seed: "d2" });
    expect(count).toBe(2);
    expect(ids).toEqual(expect.arrayContaining(mistakes));
  });

  it("слабые темы представлены чаще, чем сильные", () => {
    const accuracy: Record<string, number | null> = Object.fromEntries(PROFILE_SECTION_ORDER.map((s) => [topicOf(s), 0.9]));
    accuracy[topicOf("Уравнения")] = 0.1;
    accuracy[topicOf("Числа")] = 0.2;
    const weakIds = [topicOf("Уравнения"), topicOf("Числа")];
    const { ids, weakTopics } = composeDailyTask({ pool, topicAccuracy: accuracy, mistakeIds: [], answeredIds: new Set(), seed: "d3" });
    expect(weakTopics).toEqual(expect.arrayContaining(weakIds));
    const byId = new Map(pool.map((p) => [p.id, p.topicId]));
    const weakHits = ids.filter((id) => weakIds.includes(byId.get(id)!)).length;
    expect(weakHits).toBeGreaterThanOrEqual(4);
  });

  it("ошибка, которой нет в банке, не попадает в задание", () => {
    const { ids } = composeDailyTask({ pool, topicAccuracy: noAccuracy, mistakeIds: ["ghost"], answeredIds: new Set(["ghost"]), seed: "d4" });
    expect(ids).not.toContain("ghost");
  });
});

describe("уровни освоения и слабые темы", () => {
  it("полосы: нет ответов — unknown; <60% — weak; 60–85% — mid; ≥85% — strong", () => {
    expect(bandOf(null)).toBe("unknown");
    expect(bandOf(0.5)).toBe("weak");
    expect(bandOf(0.6)).toBe("mid");
    expect(bandOf(0.84)).toBe("mid");
    expect(bandOf(0.85)).toBe("strong");
  });

  it("три самые слабые темы с известной точностью", () => {
    const list = [
      { topicId: "a", accuracy: 0.9 },
      { topicId: "b", accuracy: null },
      { topicId: "c", accuracy: 0.2 },
      { topicId: "d", accuracy: 0.4 },
      { topicId: "e", accuracy: 0.3 },
    ];
    expect(weakestTopics(list, 3).map((t) => t.topicId)).toEqual(["c", "e", "d"]);
  });
});

describe("частые ошибки", () => {
  it("считаем ловушки по убыванию, при равенстве — по алфавиту", () => {
    expect(countTraps(["sign", "odz", "sign", null, "calc", "odz", "sign"])).toEqual([
      { trap: "sign", count: 3 },
      { trap: "odz", count: 2 },
      { trap: "calc", count: 1 },
    ]);
    expect(countTraps([null, null])).toEqual([]);
  });
});
