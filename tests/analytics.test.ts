import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { EVENT_PROPS, MAX_PROPS_BYTES, normalizePath, sanitizeProps } from "../src/lib/analytics";
import { IDLE_SECONDS, localDay, median, minutesPerDay, retentionShare, shareText } from "../scripts/report-lib";

const DAY = 24 * 60 * 60 * 1000;
const at = (y: number, m: number, d: number, h: number, min = 0) => Date.UTC(y, m - 1, d, h - 5, min); // h — время по Алматы

describe("путь страницы без персональных данных", () => {
  it("query и hash убираются, uuid и числа заменяются на :id", () => {
    expect(normalizePath("/practice/0b1c2d3e-0000-4000-8000-000000000001?x=1#y")).toBe("/practice/:id");
    expect(normalizePath("/result/123")).toBe("/result/:id");
    expect(normalizePath("/Курс/Math")).toBe("/курс/math");
  });
  it("адрес с email не попадает в аналитику", () => {
    expect(normalizePath("/me/a%40b.kz")).toBe("/me/:id");
  });
});

describe("props: только белый список и простые значения", () => {
  it("неизвестные ключи отбрасываются, персональные данные не проходят", () => {
    const out = sanitizeProps("signup", { role: "student", email: "a@b.kz", name: "Аня" });
    expect(out).toEqual({ role: "student" });
  });
  it("вложенные объекты — событие не проходит", () => {
    expect(sanitizeProps("task_answered", { source: { x: 1 } })).toBeNull();
  });
  it("props остаются маленькими даже при мусорном вводе", () => {
    const big = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`k${i}`, "x".repeat(200)]));
    const out = sanitizeProps("task_answered", { ...big, source: "y".repeat(500), correct: true });
    expect(out).toEqual({ source: "y".repeat(40), correct: true });
    expect(JSON.stringify(sanitizeProps("page_view", { path: "/".repeat(3000) }))!.length).toBeLessThan(MAX_PROPS_BYTES);
  });
  it("белый список имён событий задан", () => {
    expect(Object.keys(EVENT_PROPS)).toEqual(expect.arrayContaining(["signup", "task_answered", "exam_started", "page_view", "session_start"]));
  });
});

describe("отчёт: дни по Алматы, медианы, паузы", () => {
  it("23:30 и 00:30 по Алматы — разные дни", () => {
    expect(localDay(at(2026, 11, 25, 23, 30))).toBe(localDay(at(2026, 11, 25, 12)));
    expect(localDay(at(2026, 11, 25, 0, 30))).toBe(localDay(at(2026, 11, 25, 12)));
    expect(localDay(at(2026, 11, 26, 0, 30))).toBe(localDay(at(2026, 11, 25, 12)) + 1);
  });
  it("медиана: нечётное, чётное и пустое", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it("долгая пауза (больше 5 минут) не засчитывается в минуты", () => {
    const t0 = at(2026, 11, 25, 10);
    const events = [
      { userId: "u", at: t0 },
      { userId: "u", at: t0 + 60_000 }, // +1 мин
      { userId: "u", at: t0 + (IDLE_SECONDS + 600) * 1000 }, // пауза больше 5 минут — не считаем
    ];
    expect(minutesPerDay(events)).toEqual([1]);
  });
  it("удержание: день D1 учитывается только если уже наступил", () => {
    const cohort = [{ userId: "a", signedAt: at(2026, 11, 25, 10) }, { userId: "b", signedAt: at(2026, 11, 25, 10) }];
    const today = localDay(at(2026, 11, 26, 12));
    const sessions = new Map([["a", new Set([localDay(at(2026, 11, 26, 9))])]]);
    expect(retentionShare(cohort, sessions, today, 1)).toEqual({ base: 2, count: 1 });
    expect(retentionShare(cohort, sessions, today, 7)).toEqual({ base: 0, count: 0 });
  });
  it("доля в тексте: «3 из 4 (75%)» и «—» без базы", () => {
    expect(shareText(3, 4)).toBe("3 из 4 (75%)");
    expect(shareText(0, 0)).toBe("—");
    expect(DAY).toBeGreaterThan(0);
  });
});
