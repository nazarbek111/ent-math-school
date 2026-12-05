import { describe, expect, it } from "vitest";
import { attentionReasons, sortByAttention } from "@/lib/attention";

const NOW = Date.UTC(2026, 11, 6, 12);
const DAY = 86400_000;
const base = { lastAt: NOW - DAY, week: 20, accuracy: 0.8, overdueHomework: 0, unread: 0, planEndedAt: null };

describe("кому нужно внимание куратора", () => {
  it("активный ученик с хорошей точностью — без причин", () => {
    expect(attentionReasons(base, 40, NOW)).toEqual([]);
  });
  it("не заходил 5 дней и ни разу — разные причины", () => {
    expect(attentionReasons({ ...base, lastAt: NOW - 5 * DAY }, 40, NOW)).toEqual([{ kind: "inactive", days: 5 }]);
    expect(attentionReasons({ ...base, lastAt: null, accuracy: null }, 0, NOW)).toEqual([{ kind: "inactive", days: null }]);
  });
  it("низкая точность считается только при 10+ ответах", () => {
    expect(attentionReasons({ ...base, accuracy: 0.4 }, 5, NOW)).toEqual([]);
    expect(attentionReasons({ ...base, accuracy: 0.4 }, 12, NOW)).toEqual([{ kind: "lowAccuracy", accuracy: 0.4 }]);
  });
  it("просроченные домашки, непрочитанные и закончившийся тариф", () => {
    const r = attentionReasons({ ...base, overdueHomework: 2, unread: 1, planEndedAt: NOW - DAY }, 40, NOW);
    expect(r.map((x) => x.kind)).toEqual(["unread", "overdue", "planEnded"]);
  });
  it("сортировка: больше причин выше, потом кто дольше не заходил", () => {
    const list = sortByAttention([
      { name: "Б", lastAt: NOW - DAY, reasons: [] },
      { name: "А", lastAt: NOW - 9 * DAY, reasons: [{ kind: "inactive", days: 9 } as const] },
      { name: "В", lastAt: NOW - 4 * DAY, reasons: [{ kind: "inactive", days: 4 } as const] },
    ]);
    expect(list.map((x) => x.name)).toEqual(["А", "В", "Б"]);
  });
});
