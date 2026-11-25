import { describe, expect, it } from "vitest";
import { clampTaskCount, inReminderWindow, isCronAuthorized, isNewHomework, validateMessage } from "../src/lib/school-rules";

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

describe("clampTaskCount (5–20, по умолчанию 10)", () => {
  it("пусто и дробные → 10", () => {
    expect(clampTaskCount(null)).toBe(10);
    expect(clampTaskCount(undefined)).toBe(10);
    expect(clampTaskCount(7.5)).toBe(10);
  });
  it("границы и середина", () => {
    expect(clampTaskCount(3)).toBe(5);
    expect(clampTaskCount(25)).toBe(20);
    expect(clampTaskCount(12)).toBe(12);
  });
});

describe("validateMessage", () => {
  it("обрезает пробелы по краям", () => {
    expect(validateMessage("  привет \n")).toBe("привет");
  });
  it("пустое и из одних пробелов → null", () => {
    expect(validateMessage("")).toBeNull();
    expect(validateMessage("   ")).toBeNull();
  });
  it("ровно 1000 символов — можно, 1001 — нельзя", () => {
    expect(validateMessage("a".repeat(1000))).toHaveLength(1000);
    expect(validateMessage("a".repeat(1001))).toBeNull();
  });
});

describe("isCronAuthorized", () => {
  const secret = "s".repeat(24);
  it("без настроенного секрета маршрут всегда закрыт", () => {
    expect(isCronAuthorized(`Bearer ${secret}`, undefined)).toBe(false);
  });
  it("нет заголовка, не Bearer или неверный секрет → false", () => {
    expect(isCronAuthorized(null, secret)).toBe(false);
    expect(isCronAuthorized(`Basic ${secret}`, secret)).toBe(false);
    expect(isCronAuthorized(`Bearer ${"x".repeat(24)}`, secret)).toBe(false);
    expect(isCronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
  });
  it("верный секрет → true", () => {
    expect(isCronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
  });
});

describe("inReminderWindow", () => {
  const now = Date.parse("2026-12-01T10:00:00+05:00");
  it("внутри окна и на его границе — да", () => {
    expect(inReminderWindow(now, now + HOUR, HOUR)).toBe(true);
  });
  it("уже наступило или за окном — нет", () => {
    expect(inReminderWindow(now, now, HOUR)).toBe(false);
    expect(inReminderWindow(now, now + HOUR + 1, HOUR)).toBe(false);
    expect(inReminderWindow(now, now - HOUR, HOUR)).toBe(false);
  });
});

describe("isNewHomework", () => {
  const now = Date.parse("2026-12-01T10:00:00+05:00");
  it("выдана за последние 3 дня и срок ещё не прошёл → новая", () => {
    expect(isNewHomework(now, now - DAY, now + 5 * DAY)).toBe(true);
    expect(isNewHomework(now, now - 3 * DAY, now + 5 * DAY)).toBe(true);
  });
  it("старая или уже с прошедшим сроком → нет", () => {
    expect(isNewHomework(now, now - 4 * DAY, now + 5 * DAY)).toBe(false);
    expect(isNewHomework(now, now - DAY, now - HOUR)).toBe(false);
  });
});
