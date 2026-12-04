import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";

const { attempts, topics, questions, lessonProgress, homework, sprints, reminders } = schema;

/**
 * Старый id темы → новый id (docs/ent-format.md, раздел 6 и этап 7: 18 тем профиля по спецификации).
 * Тема, которая не меняет id (vectors-space), сюда не входит: иначе миграция удалила бы её саму.
 * Задачи, попытки, домашки и прогресс сохраняются; при переезде из 10 тем в 18 старая тема переходит
 * в одну из новых (основная по смыслу), а отдельные задания перераспределяются в банке (content/questions).
 * Профиль: prob переезжает в «Математическую грамотность».
 */
export const TOPIC_MIGRATION: Record<string, string> = {
  // этап 3 (ранние id)
  "alg-equations": "eq-basic",
  "alg-inequalities": "ineq-basic",
  "alg-progressions": "progressions",
  "alg-exp-log": "eq-exp-log",
  trig: "trig-basics",
  "calc-derivative": "analysis-modeling",
  "calc-integral": "analysis-modeling",
  "geo-plane": "planimetry-metric",
  "geo-solid": "stereo-metric",
  prob: "lit-tables-probability",
  // этап 7: 10 тем → 18 тем спецификации
  num: "radicals",
  equations: "eq-basic",
  "systems-eq": "sys-linear",
  inequalities: "ineq-basic",
  "systems-ineq": "sys-ineq",
  sequences: "progressions",
  "modeling-analysis": "analysis-modeling",
  planimetry: "planimetry-metric",
  stereometry: "stereo-metric",
};

export interface MigrationReport {
  attempts: number;
  homework: number;
  questions: number;
  lessonRows: number;
  sprints: number;
  reminders: number;
  removedTopics: string[];
}

/**
 * Переносит ссылки со старых тем на новые и удаляет старые строки тем.
 * Идемпотентна: повторный запуск ничего не меняет. Новые темы должны уже быть в БД (после db:seed).
 */
export async function migrateTopicRefs(map: Record<string, string> = TOPIC_MIGRATION): Promise<MigrationReport> {
  const report: MigrationReport = { attempts: 0, homework: 0, questions: 0, lessonRows: 0, sprints: 0, reminders: 0, removedTopics: [] };
  const newIds = [...new Set(Object.values(map))];
  const newTopics = await db.select().from(topics).where(inArray(topics.id, newIds));
  const missing = newIds.filter((id) => !newTopics.some((t) => t.id === id));
  if (missing.length) throw new Error(`Нет новых тем в БД: ${missing.join(", ")}. Сначала npm run db:seed.`);
  const subjectOf = new Map(newTopics.map((t) => [t.id, t.subjectId]));

  for (const [oldId, newId] of Object.entries(map)) {
    const [old] = await db.select({ id: topics.id }).from(topics).where(eq(topics.id, oldId)).limit(1);
    if (!old) continue; // в свежей БД старых тем не было

    // Попытки по теме: тема и предмет (для prob — литература)
    const moved = await db
      .update(attempts)
      .set({ topicId: newId, subjectId: subjectOf.get(newId) })
      .where(eq(attempts.topicId, oldId))
      .returning({ id: attempts.id });
    report.attempts += moved.length;

    const hw = await db.update(homework).set({ topicId: newId }).where(eq(homework.topicId, oldId)).returning({ id: homework.id });
    report.homework += hw.length;

    const qs = await db.update(questions).set({ topicId: newId }).where(eq(questions.topicId, oldId)).returning({ id: questions.id });
    report.questions += qs.length;

    // Спринты куратора ссылаются на тему (внешний ключ): без переноса старую строку темы не удалить
    const sp = await db.update(sprints).set({ topicId: newId }).where(eq(sprints.topicId, oldId)).returning({ id: sprints.id });
    report.sprints += sp.length;

    // Напоминания о домашке хранят тему (для эфира это название, поэтому меняем только тему домашки)
    const rem = await db
      .update(reminders)
      .set({ topicId: newId })
      .where(and(eq(reminders.topicId, oldId), eq(reminders.kind, "homework_24h")))
      .returning({ id: reminders.id });
    report.reminders += rem.length;

    // Прогресс по урокам: (userId, topicId) — первичный ключ, поэтому при слиянии двух старых уроков
    // в один новый оставляем самую раннюю дату прочтения.
    const rows = await db.select().from(lessonProgress).where(eq(lessonProgress.topicId, oldId));
    for (const r of rows) {
      const [existing] = await db
        .select()
        .from(lessonProgress)
        .where(and(eq(lessonProgress.userId, r.userId), eq(lessonProgress.topicId, newId)))
        .limit(1);
      if (!existing) {
        await db.insert(lessonProgress).values({ userId: r.userId, topicId: newId, readAt: r.readAt });
      } else if (r.readAt < existing.readAt) {
        await db
          .update(lessonProgress)
          .set({ readAt: r.readAt })
          .where(and(eq(lessonProgress.userId, r.userId), eq(lessonProgress.topicId, newId)));
      }
      report.lessonRows++;
    }
    await db.delete(lessonProgress).where(eq(lessonProgress.topicId, oldId));

    await db.delete(topics).where(eq(topics.id, oldId));
    report.removedTopics.push(oldId);
  }
  return report;
}
