import { describe, expect, it } from "vitest";
import {
  activeSubscription,
  almatyDayStart,
  can,
  dailyTaskLimit,
  FREE_TASKS_PER_DAY,
  formatPriceKzt,
  PLAN_PRICES_KZT,
  tierOf,
  trialEndsAt,
  TRIAL_DAYS,
  type SubscriptionRow,
} from "../src/lib/plans";

const H = 60 * 60 * 1000;
const DAY = 24 * H;
const NOW = Date.UTC(2026, 10, 25, 12, 0); // 25 ноября 2026, 12:00 UTC

const sub = (over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  plan: "pro",
  startsAt: NOW - DAY,
  endsAt: NOW + DAY,
  source: "manual",
  ...over,
});

describe("цены — один источник правды", () => {
  it("цены тарифов совпадают с витриной: 2 990 / 12 990 / 29 990 ₸", () => {
    expect(PLAN_PRICES_KZT).toEqual({ starter: 2990, pro: 12990, vip: 29990 });
    expect(formatPriceKzt(PLAN_PRICES_KZT.starter)).toBe("2 990 ₸");
    expect(formatPriceKzt(PLAN_PRICES_KZT.pro)).toBe("12 990 ₸");
    expect(formatPriceKzt(PLAN_PRICES_KZT.vip)).toBe("29 990 ₸");
  });
});

describe("активная подписка", () => {
  it("нет строк — нет подписки", () => {
    expect(activeSubscription([], NOW)).toBeNull();
  });

  it("истёкшая и будущая не считаются действующими", () => {
    expect(activeSubscription([sub({ endsAt: NOW })], NOW)).toBeNull();
    expect(activeSubscription([sub({ startsAt: NOW + 1 })], NOW)).toBeNull();
  });

  it("среди действующих побеждает выданная последней", () => {
    const trial = sub({ plan: "pro", source: "trial", startsAt: NOW - 2 * DAY });
    const manual = sub({ plan: "starter", source: "manual", startsAt: NOW - DAY });
    expect(activeSubscription([trial, manual], NOW)).toBe(manual);
  });
});

describe("уровень доступа", () => {
  it("куратор — staff, подписка ему не нужна", () => {
    expect(tierOf("curator", null)).toBe("staff");
    expect(can("staff", "pro")).toBe(true);
    expect(can("staff", "exam")).toBe(true);
  });

  it("ученик без подписки — free", () => {
    expect(tierOf("student", null)).toBe("free");
  });

  it("starter: ИИ и пробник, но без куратора", () => {
    expect(can("starter", "ai")).toBe(true);
    expect(can("starter", "exam")).toBe(true);
    expect(can("starter", "pro")).toBe(false);
  });

  it("pro и vip: всё, включая куратора", () => {
    for (const p of ["pro", "vip"] as const) {
      expect(can(p, "ai")).toBe(true);
      expect(can(p, "exam")).toBe(true);
      expect(can(p, "pro")).toBe(true);
    }
  });

  it("free: ничего платного", () => {
    expect(can("free", "ai")).toBe(false);
    expect(can("free", "exam")).toBe(false);
    expect(can("free", "pro")).toBe(false);
  });
});

describe("бесплатный уровень и пробная неделя", () => {
  it("free — лимит задач в день, у остальных лимита нет", () => {
    expect(dailyTaskLimit("free")).toBe(FREE_TASKS_PER_DAY);
    expect(dailyTaskLimit("starter")).toBeNull();
    expect(dailyTaskLimit("pro")).toBeNull();
    expect(dailyTaskLimit("staff")).toBeNull();
  });

  it("пробная неделя — ровно TRIAL_DAYS суток от регистрации", () => {
    expect(TRIAL_DAYS).toBe(7);
    expect(trialEndsAt(NOW) - NOW).toBe(7 * DAY);
  });
});

describe("день по Алматы", () => {
  it("начало дня — полночь по Алматы (UTC+5), а не UTC", () => {
    // 25 ноября 2026, 03:00 по Алматы = 24 ноября 22:00 UTC → день начался 24 ноября 19:00 UTC (= 25 ноября 00:00 Алматы)
    const almatyMorning = Date.UTC(2026, 10, 24, 22, 0);
    expect(almatyDayStart(almatyMorning)).toBe(Date.UTC(2026, 10, 24, 19, 0));
  });

  it("в 23:30 по Алматы ещё тот же день, в 00:30 — уже новый", () => {
    const start = Date.UTC(2026, 10, 24, 19, 0); // 25 ноября 00:00 Алматы
    expect(almatyDayStart(start + 23.5 * H)).toBe(start);
    expect(almatyDayStart(start + 24.5 * H)).toBe(start + DAY);
  });
});
