import "server-only";
import { gte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { alertAdmin, alertKey } from "@/lib/alerts";

const ALMATY_OFFSET = 5 * 60 * 60 * 1000;

/** Начало текущего месяца по Алматы, мс UTC. */
export function almatyMonthStart(now: number): number {
  const local = new Date(now + ALMATY_OFFSET);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - ALMATY_OFFSET;
}

/** Стоимость в тенге по числу токенов и ценам за миллион токенов. */
export function tokenCostKzt(promptTokens: number, completionTokens: number, inPerMtok: number, outPerMtok: number): number {
  return (promptTokens * inPerMtok + completionTokens * outPerMtok) / 1_000_000;
}

/** Грубая оценка токенов по длине текста, когда провайдер не вернул usage (≈ 3 символа на токен, с запасом). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3);
}

/** Лимит выключен, если AI_MONTHLY_BUDGET_KZT не задан. */
export function aiBudgetLimit(): number | null {
  const v = getEnv().AI_MONTHLY_BUDGET_KZT;
  return v === undefined ? null : v;
}

export interface AiBudgetState {
  limit: number | null;
  spent: number;
  exceeded: boolean;
}

export async function aiBudgetState(now = Date.now()): Promise<AiBudgetState> {
  const limit = aiBudgetLimit();
  const [r] = await db
    .select({ spent: sql<number>`coalesce(sum(${schema.aiUsage.costKzt}), 0)` })
    .from(schema.aiUsage)
    .where(gte(schema.aiUsage.createdAt, new Date(almatyMonthStart(now))));
  const spent = Number(r?.spent ?? 0);
  return { limit, spent, exceeded: limit !== null && spent >= limit };
}

/**
 * Перед запросом к ИИ: если месячный лимит выбран — ИИ временно выключен, админ получает сообщение (раз в 10 минут).
 */
export async function aiBudgetAllows(now = Date.now()): Promise<boolean> {
  const st = await aiBudgetState(now);
  if (!st.exceeded) return true;
  const month = new Date(almatyMonthStart(now)).toISOString().slice(0, 7);
  await alertAdmin(alertKey("ai-budget", month), `лимит ИИ исчерпан за ${month}: потрачено ${Math.round(st.spent)} ₸ из ${st.limit} ₸. ИИ отключён до следующего месяца.`, now);
  return false;
}

/** Учёт одного успешного запроса. Цены берём из env; без них лимит не включается (проверка в env). */
export async function recordAiUsage(model: string, promptTokens: number, completionTokens: number, estimated: boolean, now = Date.now()): Promise<number> {
  const env = getEnv();
  const cost = tokenCostKzt(promptTokens, completionTokens, env.AI_PRICE_INPUT_KZT_PER_MTOK ?? 0, env.AI_PRICE_OUTPUT_KZT_PER_MTOK ?? 0);
  await db.insert(schema.aiUsage).values({ createdAt: new Date(now), model, promptTokens, completionTokens, costKzt: cost, estimated });
  return cost;
}
