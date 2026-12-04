import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/lib/env";

const base = { DATABASE_URL: "file:local.db" };

describe("env: оплата, сообщения администратору, лимит ИИ", () => {
  it("номер Kaspi — только формат +7XXXXXXXXXX", () => {
    expect(parseEnv({ ...base, KASPI_PHONE: "+77011234567" }).ok).toBe(true);
    expect(parseEnv({ ...base, KASPI_PHONE: "87011234567" }).ok).toBe(false);
    expect(parseEnv({ ...base, KASPI_PHONE: "+7 701 123 45 67" }).ok).toBe(false);
    expect(parseEnv({ ...base, KASPI_PHONE: "" }).ok).toBe(true); // пусто — оплата выключена
  });

  it("chat id администратора — число (с минусом для групп)", () => {
    expect(parseEnv({ ...base, ADMIN_TELEGRAM_CHAT_ID: "-1001234567890" }).ok).toBe(true);
    expect(parseEnv({ ...base, ADMIN_TELEGRAM_CHAT_ID: "@admin" }).ok).toBe(false);
  });

  it("лимит ИИ без цен токенов — ошибка: иначе расходы не считаются", () => {
    const r = parseEnv({ ...base, AI_MONTHLY_BUDGET_KZT: "50000" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("AI_PRICE_INPUT_KZT_PER_MTOK");
    expect(parseEnv({ ...base, AI_MONTHLY_BUDGET_KZT: "50000", AI_PRICE_INPUT_KZT_PER_MTOK: "100", AI_PRICE_OUTPUT_KZT_PER_MTOK: "400" }).ok).toBe(true);
  });

  it("лимит не может быть отрицательным; пустой лимит — без ограничения", () => {
    expect(parseEnv({ ...base, AI_MONTHLY_BUDGET_KZT: "-1", AI_PRICE_INPUT_KZT_PER_MTOK: "1", AI_PRICE_OUTPUT_KZT_PER_MTOK: "1" }).ok).toBe(false);
    expect(parseEnv({ ...base, AI_MONTHLY_BUDGET_KZT: "" }).ok).toBe(true);
  });
});
