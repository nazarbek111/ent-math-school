import "server-only";
import { and, asc, desc, eq, inArray, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { pick, type Lang } from "@/lib/i18n";
import { getSubjects, getTopicsOverview } from "@/lib/practice";
import { planEndedAt } from "@/lib/plans";
import { subscriptionRowsFor } from "@/lib/subscriptions";

const { users, answers, reviewItems, questions, options, topics } = schema;
const DAY = 24 * 60 * 60 * 1000;

export interface StudentRow {
  id: string;
  name: string;
  total: number;
  week: number;
  accuracy: number | null;
  lastAt: number | null;
  due: number;
  weakTopics: number;
  /** Тариф закончился (дата, мс). null — тариф действует или его не было. Данные видны только для чтения. */
  planEndedAt: number | null;
}

/** Ученики куратора со сводкой. Учеников у одного куратора десятки, поэтому считаем в памяти. */
export async function listStudents(curatorId: string, lang: Lang): Promise<StudentRow[]> {
  const students = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.curatorId, curatorId), eq(users.role, "student")))
    .orderBy(asc(users.name));
  if (!students.length) return [];
  const ids = students.map((s) => s.id);
  const now = Date.now();

  const [ans, due, subjects, subsByUser] = await Promise.all([
    db.select({ userId: answers.userId, at: answers.answeredAt, ok: answers.isCorrect }).from(answers).where(inArray(answers.userId, ids)),
    db
      .select({ userId: reviewItems.userId })
      .from(reviewItems)
      .where(and(inArray(reviewItems.userId, ids), lte(reviewItems.dueAt, new Date()))),
    getSubjects(lang),
    subscriptionRowsFor(ids),
  ]);

  return Promise.all(
    students.map(async (s) => {
      const mine = ans.filter((a) => a.userId === s.id);
      const correct = mine.filter((a) => a.ok).length;
      const overviews = await Promise.all(subjects.map((sub) => getTopicsOverview(s.id, sub.id, lang)));
      return {
        id: s.id,
        name: s.name ?? "—",
        total: mine.length,
        week: mine.filter((a) => now - a.at.getTime() < 7 * DAY).length,
        accuracy: mine.length ? correct / mine.length : null,
        lastAt: mine.length ? Math.max(...mine.map((a) => a.at.getTime())) : null,
        due: due.filter((d) => d.userId === s.id).length,
        weakTopics: overviews.flat().filter((tp) => tp.mastery.level === "weak").length,
        planEndedAt: planEndedAt(subsByUser.get(s.id) ?? [], now),
      };
    }),
  );
}

/** Карточка ученика: только если он привязан именно к этому куратору. */
export async function getStudentDetail(curatorId: string, studentId: string, lang: Lang) {
  const [s] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.id, studentId), eq(users.curatorId, curatorId)))
    .limit(1);
  if (!s) return null;

  const subjects = await getSubjects(lang);
  const topicsBySubject = await Promise.all(subjects.map((sub) => getTopicsOverview(s.id, sub.id, lang)));

  // Последние 10 ошибок с текстом задачи, ответом ученика и верным ответом
  const wrong = await db
    .select({ questionId: answers.questionId, selected: answers.selected, at: answers.answeredAt })
    .from(answers)
    .where(and(eq(answers.userId, s.id), eq(answers.isCorrect, false)))
    .orderBy(desc(answers.answeredAt))
    .limit(10);
  const qIds = [...new Set(wrong.map((w) => w.questionId))];
  const [qRows, oRows, tRows] = qIds.length
    ? await Promise.all([
        db.select().from(questions).where(inArray(questions.id, qIds)),
        db.select().from(options).where(inArray(options.questionId, qIds)),
        db.select().from(topics),
      ])
    : [[], [], []];

  const mistakes = wrong.map((w) => {
    const q = qRows.find((r) => r.id === w.questionId);
    const opts = oRows.filter((o) => o.questionId === w.questionId);
    const sel = JSON.parse(w.selected) as string[];
    const topic = tRows.find((tp) => tp.id === q?.topicId);
    return {
      at: w.at.getTime(),
      topic: topic ? (lang === "kz" ? topic.nameKz : topic.nameRu) : "",
      prompt: q ? pick(lang, q.promptRu, q.promptKz).text : w.questionId,
      chosen: opts.filter((o) => sel.includes(o.id)).map((o) => pick(lang, o.textRu, o.textKz).text),
      correct: opts.filter((o) => o.isCorrect).map((o) => pick(lang, o.textRu, o.textKz).text),
    };
  });

  const planEnded = planEndedAt((await subscriptionRowsFor([s.id])).get(s.id) ?? [], Date.now());
  return {
    id: s.id,
    name: s.name ?? "—",
    planEndedAt: planEnded,
    subjects: subjects.map((sub, i) => ({ ...sub, topics: topicsBySubject[i] })),
    mistakes,
  };
}
