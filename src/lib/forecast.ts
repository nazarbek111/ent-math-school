import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { topicMastery } from "@/lib/mastery";
import { bandOf, type Band } from "@/lib/plan-rules";
import { forecastScore } from "@/lib/school-rules";

/** Минимум уникальных ответов по предмету, чтобы прогноз показывался. */
export const FORECAST_MIN_ANSWERS = 20;

export interface TopicForecast {
  topicId: string;
  sectionRu: string;
  nameRu: string;
  nameKz: string;
  accuracy: number | null;
  answered: number;
  total: number;
  band: Band;
}

export interface SubjectProgress {
  /** Последний ответ на каждое задание предмета: ok и тема */
  last: Map<string, { ok: boolean; topic: string }>;
  topics: TopicForecast[];
}

/**
 * Состояние предмета по последним ответам. before — момент, на который считаем (для «было/стало»).
 * Без порога: пригодно и для плана до 20 ответов.
 */
export async function subjectProgress(userId: string, subjectId: string, before?: number): Promise<SubjectProgress> {
  const conds = [eq(schema.answers.userId, userId), eq(schema.topics.subjectId, subjectId)];
  if (before !== undefined) conds.push(sql`${schema.answers.answeredAt} < ${before}`);
  const rows = await db
    .select({ q: schema.answers.questionId, ok: schema.answers.isCorrect, topic: schema.questions.topicId })
    .from(schema.answers)
    .innerJoin(schema.questions, eq(schema.answers.questionId, schema.questions.id))
    .innerJoin(schema.topics, eq(schema.questions.topicId, schema.topics.id))
    .where(and(...conds))
    .orderBy(desc(schema.answers.answeredAt));
  const last = new Map<string, { ok: boolean; topic: string }>();
  for (const r of rows) if (!last.has(r.q)) last.set(r.q, { ok: r.ok, topic: r.topic });

  const subjectTopics = await db
    .select({ id: schema.topics.id, sectionRu: schema.topics.sectionRu, nameRu: schema.topics.nameRu, nameKz: schema.topics.nameKz })
    .from(schema.topics)
    .where(eq(schema.topics.subjectId, subjectId));
  const qCount = await db
    .select({ topic: schema.questions.topicId, n: sql<number>`count(*)` })
    .from(schema.questions)
    .innerJoin(schema.topics, eq(schema.questions.topicId, schema.topics.id))
    .where(eq(schema.topics.subjectId, subjectId))
    .groupBy(schema.questions.topicId);

  const topics: TopicForecast[] = subjectTopics.map((tp) => {
    const res = [...last.values()].filter((v) => v.topic === tp.id).map((v) => v.ok);
    const m = topicMastery(Number(qCount.find((q) => q.topic === tp.id)?.n ?? 0), res);
    return { topicId: tp.id, sectionRu: tp.sectionRu, nameRu: tp.nameRu, nameKz: tp.nameKz, accuracy: m.accuracy, answered: m.answered, total: m.total, band: bandOf(m.accuracy) };
  });
  return { last, topics };
}

export type Forecast =
  | { ready: false; answered: number; need: number; max: number }
  | { ready: true; answered: number; score: number; covered: number; max: number; topics: TopicForecast[] };

/** Прогноз балла: показывается, когда есть FORECAST_MIN_ANSWERS ответов. Тема без ответов — ноль. */
export async function forecastAt(userId: string | null, subjectId: string, max: number, before?: number): Promise<Forecast> {
  if (!userId) return { ready: false, answered: 0, need: FORECAST_MIN_ANSWERS, max };
  const p = await subjectProgress(userId, subjectId, before);
  const answered = p.last.size;
  if (answered < FORECAST_MIN_ANSWERS) return { ready: false, answered, need: FORECAST_MIN_ANSWERS - answered, max };
  const accuracies = p.topics.map((t) => t.accuracy);
  return { ready: true, answered, score: forecastScore(accuracies, max), covered: accuracies.filter((a) => a !== null).length, max, topics: p.topics };
}
