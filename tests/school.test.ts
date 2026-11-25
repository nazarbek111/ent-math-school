import { describe, expect, it } from "vitest";
import { topicMastery } from "../src/lib/mastery";
import { almatyDate, forecastScore, lessonStatus, normalizePhone, weekStart } from "../src/lib/school-rules";

describe("weekStart (понедельник 00:00 по Алматы)", () => {
  it("среда днём → понедельник 00:00 +05:00", () => {
    const wed = Date.parse("2026-11-25T14:00:00+05:00");
    expect(new Date(weekStart(wed)).toISOString()).toBe("2026-11-22T19:00:00.000Z");
  });
  it("понедельник 00:30 по Алматы (ещё воскресенье по UTC) → этот же понедельник", () => {
    const mon = Date.parse("2026-11-23T00:30:00+05:00");
    expect(weekStart(mon)).toBe(Date.parse("2026-11-23T00:00:00+05:00"));
  });
  it("воскресенье 23:59 → прошлый понедельник", () => {
    const sun = Date.parse("2026-11-29T23:59:00+05:00");
    expect(weekStart(sun)).toBe(Date.parse("2026-11-23T00:00:00+05:00"));
  });
});

describe("lessonStatus", () => {
  it("не открывал → new, прочитал → read", () => {
    expect(lessonStatus(false, topicMastery(5, []))).toBe("new");
    expect(lessonStatus(true, topicMastery(5, []))).toBe("read");
  });
  it("решал, но мало ответов или слабо → practice", () => {
    expect(lessonStatus(false, topicMastery(5, [true, true]))).toBe("practice");
    expect(lessonStatus(true, topicMastery(5, [false, false, true]))).toBe("practice");
  });
  it("≥ 60% при минимум 3 ответах → done", () => {
    expect(lessonStatus(false, topicMastery(5, [true, true, false]))).toBe("done");
  });
});

describe("almatyDate", () => {
  it("срок без времени — конец дня по Алматы", () => {
    expect(almatyDate("2026-12-01")?.toISOString()).toBe("2026-12-01T18:59:00.000Z");
  });
  it("кривой ввод → null", () => {
    expect(almatyDate("01.12.2026")).toBeNull();
    expect(almatyDate("2026-12-01", "7pm")).toBeNull();
  });
});

describe("normalizePhone", () => {
  it("разные записи одного номера", () => {
    expect(normalizePhone("+7 701 123 45 67")).toBe("+77011234567");
    expect(normalizePhone("8 (701) 123-45-67")).toBe("+77011234567");
    expect(normalizePhone("77011234567")).toBe("+77011234567");
  });
  it("не казахстанский или неполный → null", () => {
    expect(normalizePhone("+1 202 555 0100")).toBeNull();
    expect(normalizePhone("8701123")).toBeNull();
  });
});

describe("forecastScore", () => {
  it("нерешённые темы считаются как 0", () => {
    expect(forecastScore([1, 1, null, null])).toBe(25);
  });
  it("все темы на 80% → 40 из 50", () => {
    expect(forecastScore([0.8, 0.8, 0.8])).toBe(40);
  });
});
