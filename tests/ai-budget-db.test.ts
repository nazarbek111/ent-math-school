import { freshSchemaDb } from "./support/schema-template";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ALMATY = 5 * 60 * 60 * 1000;
const almaty = (y: number, m: number, d: number, h = 0) => Date.UTC(y, m - 1, d, h) - ALMATY;

type Mods = { budget: typeof import("../src/lib/ai-budget"); db: typeof import("../src/lib/db").db; schema: typeof import("../src/lib/db").schema };
let m: Mods;
const sent: string[] = [];

beforeAll(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "ent-budget-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
  process.env.AI_MONTHLY_BUDGET_KZT = "1000";
  process.env.AI_PRICE_INPUT_KZT_PER_MTOK = "1000";
  process.env.AI_PRICE_OUTPUT_KZT_PER_MTOK = "4000";
  process.env.TELEGRAM_BOT_TOKEN = "123456789:" + "B".repeat(35);
  process.env.ADMIN_TELEGRAM_CHAT_ID = "-1001111111111";
  freshSchemaDb(process.env.DATABASE_URL.replace(/^file:/, ""));
  const { db, schema } = await import("../src/lib/db");
  m = { budget: await import("../src/lib/ai-budget"), db, schema };
});

beforeEach(() => {
  sent.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(String(JSON.parse(String(init.body ?? "{}")).text));
      return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
    }),
  );
});

describe("месячный лимит расходов на ИИ", () => {
  it("месяц считается по Алматы: 1 января в 00:30 по Алматы уже новый месяц", () => {
    const boundary = almaty(2027, 1, 1, 0) + 30 * 60 * 1000;
    expect(m.budget.almatyMonthStart(boundary)).toBe(almaty(2027, 1, 1));
    // 31 декабря 23:30 по Алматы — ещё декабрь, хотя в UTC это уже 18:30
    expect(m.budget.almatyMonthStart(almaty(2026, 12, 31, 23) + 30 * 60 * 1000)).toBe(almaty(2026, 12, 1));
  });

  it("стоимость: токены × цена за миллион, в тенге", () => {
    // 1000 входных по 1000 ₸/млн = 1 ₸; 500 выходных по 4000 ₸/млн = 2 ₸
    expect(m.budget.tokenCostKzt(1000, 500, 1000, 4000)).toBeCloseTo(3, 10);
    expect(m.budget.estimateTokens("абвгд")).toBe(2);
  });

  it("запросы копятся; при исчерпании лимита ИИ закрыт и админ получает сообщение", async () => {
    const now = almaty(2026, 12, 10, 12);
    expect((await m.budget.aiBudgetState(now)).exceeded).toBe(false);
    expect(await m.budget.aiBudgetAllows(now)).toBe(true);
    // 600 000 входных + 0 выходных = 600 ₸; второй такой же — 1200 ₸ > 1000
    await m.budget.recordAiUsage("m", 600_000, 0, false, now);
    expect(await m.budget.aiBudgetAllows(now)).toBe(true);
    await m.budget.recordAiUsage("m", 600_000, 0, false, now);
    const st = await m.budget.aiBudgetState(now);
    expect(st.exceeded).toBe(true);
    expect(st.spent).toBeCloseTo(1200, 5);
    expect(await m.budget.aiBudgetAllows(now)).toBe(false);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("лимит ИИ исчерпан");
    // Повтор того же дня не шлёт второе сообщение
    expect(await m.budget.aiBudgetAllows(now + 60_000)).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it("новый месяц — лимит снова свободен, старые расходы не считаются", async () => {
    const next = almaty(2027, 1, 2, 12);
    expect((await m.budget.aiBudgetState(next)).spent).toBe(0);
    expect(await m.budget.aiBudgetAllows(next)).toBe(true);
  });
});
