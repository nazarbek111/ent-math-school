import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";

const { attempts, topics, questions, lessonProgress, homework } = schema;

/**
 * Старый id темы → новый id (docs/ent-format.md, раздел 6).
 * Профиль: 10 разделов спецификации. prob переезжает в «Математическую грамотность».
 * Попытки, прогресс по урокам и домашки сохраняются: переносится только id темы.
 */
export const TOPIC_MIGRATION: Record<string, string> = {
  "alg-equations": "equations",
  "alg-inequalities": "inequalities",
  "alg-progressions": "sequences",
  "alg-exp-log": "num",
  trig: "num",
  "calc-derivative": "modeling-analysis",
  "calc-integral": "modeling-analysis",
  "geo-plane": "planimetry",
  "geo-solid": "stereometry",
  prob: "lit-tables-probability",
};

export interface MigrationReport {
  attempts: number;
  homework: number;
  questions: number;
  lessonRows: number;
  removedTopics: string[];
}

/**
 * Переносит ссылки со старых тем на новые и удаляет старые строки тем.
 * Идемпотентна: повторный запуск ничего не меняет. Новые темы должны уже быть в БД (после db:seed).
 */
export async function migrateTopicRefs(map: Record<string, string> = TOPIC_MIGRATION): Promise<MigrationReport> {
  const report: MigrationReport = { attempts: 0, homework: 0, questions: 0, lessonRows: 0, removedTopics: [] };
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
