import "server-only";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { dayKey, heatmap, streak, type HeatCell } from "@/lib/activity";
import type { Lang } from "@/lib/i18n";

const { answers, attempts, subjects } = schema;

/** Цель на день — небольшая, чтобы её реально выполнять каждый день */
export const DAILY_GOAL = 10;

export interface UserStats {
  totalAnswered: number;
  totalCorrect: number;
  today: number;
  streak: number;
  activeDays: number;
  heat: HeatCell[][];
}

export async function getUserStats(userId: string | null, weeks = 12): Promise<UserStats> {
  const today = dayKey(Date.now());
  if (!userId) return { totalAnswered: 0, totalCorrect: 0, today: 0, streak: 0, activeDays: 0, heat: heatmap(new Map(), today, weeks) };

  const rows = await db.select({ at: answers.answeredAt, ok: answers.isCorrect }).from(answers).where(eq(answers.userId, userId));

  const counts = new Map<number, number>();
  let correct = 0;
  for (const r of rows) {
    const d = dayKey(r.at.getTime());
    counts.set(d, (counts.get(d) ?? 0) + 1);
    if (r.ok) correct++;
  }
  const days = new Set(counts.keys());
  return {
    totalAnswered: rows.length,
    totalCorrect: correct,
    today: counts.get(today) ?? 0,
    streak: streak(days, today),
    activeDays: days.size,
    heat: heatmap(counts, today, weeks),
  };
}

export async function getExamHistory(userId: string | null, lang: Lang) {
  if (!userId) return [];
  const rows = await db
    .select({
      id: attempts.id,
      subjectId: attempts.subjectId,
      nameRu: subjects.nameRu,
      nameKz: subjects.nameKz,
      startedAt: attempts.startedAt,
      finishedAt: attempts.finishedAt,
      questionIds: attempts.questionIds,
      points: sql<number>`coalesce((select sum(${answers.points}) from ${answers} where ${answers.attemptId} = ${attempts.id}), 0)`,
    })
    .from(attempts)
    .leftJoin(subjects, eq(attempts.subjectId, subjects.id))
    .where(and(eq(attempts.userId, userId), eq(attempts.mode, "exam"), isNotNull(attempts.finishedAt)))
    .orderBy(desc(attempts.startedAt))
    .limit(20);
  return rows.map((r) => ({
    id: r.id,
    subjectId: r.subjectId,
    subject: (lang === "kz" ? r.nameKz : r.nameRu) ?? "",
    finishedAt: r.finishedAt!.getTime(),
    points: Number(r.points),
    questions: (JSON.parse(r.questionIds) as string[]).length,
  }));
}
