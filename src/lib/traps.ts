import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { visibleStatuses } from "@/lib/content-status";
import { countTraps } from "@/lib/plan-rules";
import { insertAttempt, SESSION_SIZE } from "@/lib/practice";
import { seededShuffle } from "@/lib/shuffle";
import type { TrapType } from "@/lib/db/schema";

const { answers, options, questions } = schema;

/**
 * «Твои частые ошибки»: по всем неверным ответам ученика — какие типы ловушек он выбирал.
 * Считаем варианты, которые он отметил и которые помечены типом ловушки. Ответы-матчинги не учитываем.
 */
export async function myMistakeTraps(userId: string): Promise<{ trap: string; count: number }[]> {
  const rows = await db
    .select({ selected: answers.selected })
    .from(answers)
    .where(and(eq(answers.userId, userId), eq(answers.isCorrect, false)));
  const picked: string[][] = [];
  for (const r of rows) {
    const v = JSON.parse(r.selected) as unknown;
    if (Array.isArray(v)) picked.push(v.filter((x): x is string => typeof x === "string"));
  }
  const ids = [...new Set(picked.flat())];
  if (!ids.length) return [];
  const trapOf = new Map(
    (await db.select({ id: options.id, trap: options.trap }).from(options).where(inArray(options.id, ids))).map((o) => [o.id, o.trap]),
  );
  return countTraps(picked.flat().map((id) => trapOf.get(id) ?? null));
}

/**
 * Тренировка по типу ошибки: сначала задания, где ученик уже попадал в эту ловушку, потом остальные задания,
 * где такая ловушка есть среди неверных вариантов. Попытка — режим trap, как обычная тренировка.
 */
export async function startTrapTraining(userId: string, trap: TrapType, size = SESSION_SIZE, now = new Date()): Promise<string | null> {
  const trapOptions = await db
    .select({ questionId: options.questionId })
    .from(options)
    .innerJoin(questions, eq(options.questionId, questions.id))
    .where(and(eq(options.trap, trap), inArray(questions.status, visibleStatuses())));
  const pool = [...new Set(trapOptions.map((r) => r.questionId))];
  if (!pool.length) return null;

  const mine = await db
    .select({ selected: answers.selected, questionId: answers.questionId })
    .from(answers)
    .where(and(eq(answers.userId, userId), eq(answers.isCorrect, false)));
  const trapIds = new Set(
    (await db.select({ id: options.id }).from(options).where(eq(options.trap, trap))).map((o) => o.id),
  );
  const hit = new Set(
    mine
      .filter((r) => {
        const v = JSON.parse(r.selected) as unknown;
        return Array.isArray(v) && v.some((id) => typeof id === "string" && trapIds.has(id));
      })
      .map((r) => r.questionId),
  );
  const seed = `trap:${userId}:${trap}:${now.getTime()}`;
  const ids = [...seededShuffle(pool.filter((id) => hit.has(id)), seed + "h"), ...seededShuffle(pool.filter((id) => !hit.has(id)), seed + "o")].slice(
    0,
    size,
  );
  if (!ids.length) return null;
  return insertAttempt(userId, { mode: "trap", subjectId: null, questionIds: ids, trap }, now);
}
