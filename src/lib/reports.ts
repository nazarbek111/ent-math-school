import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { ReportReason } from "@/lib/db/schema";

const { reports, questions, topics, subjects } = schema;

/** Одна жалоба на вопрос от одного пользователя: повтор обновляет причину и комментарий. */
export async function createReport(userId: string, questionId: string, reason: ReportReason, comment: string | null) {
  const [q] = await db.select({ id: questions.id }).from(questions).where(eq(questions.id, questionId)).limit(1);
  if (!q) return false;
  await db
    .insert(reports)
    .values({ id: crypto.randomUUID(), userId, questionId, reason, comment, status: "open", createdAt: new Date() })
    .onConflictDoUpdate({
      target: [reports.userId, reports.questionId],
      set: { reason, comment, status: "open", createdAt: new Date() },
    });
  return true;
}

export async function listOpenReports() {
  return db
    .select({
      id: reports.id,
      questionId: reports.questionId,
      reason: reports.reason,
      comment: reports.comment,
      createdAt: reports.createdAt,
      prompt: questions.promptRu,
      subject: subjects.nameRu,
    })
    .from(reports)
    .innerJoin(questions, eq(reports.questionId, questions.id))
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .innerJoin(subjects, eq(topics.subjectId, subjects.id))
    .where(eq(reports.status, "open"))
    .orderBy(desc(reports.createdAt))
    .limit(200);
}

export async function resolveReport(id: string) {
  await db.update(reports).set({ status: "resolved" }).where(eq(reports.id, id));
}

/** Здоровье контента: что уже проверено, где нет перевода, на что жалуются */
export async function contentHealth() {
  const rows = await db
    .select({
      subject: subjects.nameRu,
      status: questions.status,
      verified: sql<number>`sum(case when ${questions.verifiedAt} is not null then 1 else 0 end)`,
      noKz: sql<number>`sum(case when ${questions.promptKz} is null or ${questions.explanationKz} is null then 1 else 0 end)`,
      n: sql<number>`count(*)`,
    })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .innerJoin(subjects, eq(topics.subjectId, subjects.id))
    .groupBy(subjects.nameRu, questions.status);

  const hot = await db
    .select({ questionId: reports.questionId, prompt: questions.promptRu, n: sql<number>`count(*)` })
    .from(reports)
    .innerJoin(questions, eq(reports.questionId, questions.id))
    .where(eq(reports.status, "open"))
    .groupBy(reports.questionId, questions.promptRu)
    .orderBy(desc(sql`count(*)`))
    .limit(10);

  return {
    rows: rows.map((r) => ({ ...r, verified: Number(r.verified), noKz: Number(r.noKz), n: Number(r.n) })),
    hot: hot.map((h) => ({ ...h, n: Number(h.n) })),
  };
}
