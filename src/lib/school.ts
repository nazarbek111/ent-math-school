import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { type Lang } from "@/lib/i18n";
import { topicMastery, type TopicMastery } from "@/lib/mastery";
import { createAttempt, getSubjects, getTopicsOverview } from "@/lib/practice";
import { getLesson } from "@/lib/reference-data";
import { forecastScore, lessonStatus, weekStart, type LessonStatus } from "@/lib/school-rules";

export type { LessonStatus };

const { users, topics, questions, attempts, answers, lessonProgress, homework, lives, notes, leads } = schema;


// ---------- курс ----------

export interface CourseLesson {
  topicId: string;
  name: string;
  minutes: number;
  status: LessonStatus;
  mastery: TopicMastery;
}

export async function getCourse(userId: string | null, lang: Lang) {
  const subjects = await getSubjects(lang);
  const read = userId
    ? new Set((await db.select({ t: lessonProgress.topicId }).from(lessonProgress).where(eq(lessonProgress.userId, userId))).map((r) => r.t))
    : new Set<string>();

  return Promise.all(
    subjects.map(async (sub) => {
      const overview = await getTopicsOverview(userId, sub.id, lang);
      const sections: { name: string; lessons: CourseLesson[] }[] = [];
      for (const tp of overview) {
        const lesson = getLesson(tp.id);
        if (!lesson) continue;
        let sec = sections.find((s) => s.name === tp.section);
        if (!sec) sections.push((sec = { name: tp.section, lessons: [] }));
        sec.lessons.push({ topicId: tp.id, name: tp.name, minutes: lesson.minutes, status: lessonStatus(read.has(tp.id), tp.mastery), mastery: tp.mastery });
      }
      const all = sections.flatMap((s) => s.lessons);
      return { ...sub, sections, done: all.filter((l) => l.status === "done").length, total: all.length };
    }),
  );
}

export async function isLessonRead(userId: string | null, topicId: string): Promise<boolean> {
  if (!userId) return false;
  const [r] = await db
    .select({ t: lessonProgress.topicId })
    .from(lessonProgress)
    .where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.topicId, topicId)))
    .limit(1);
  return Boolean(r);
}

export async function markLessonRead(userId: string, topicId: string): Promise<void> {
  await db.insert(lessonProgress).values({ userId, topicId, readAt: new Date() }).onConflictDoNothing();
}

// ---------- домашние задания ----------

export interface HomeworkStatus {
  state: "todo" | "started" | "done" | "late";
  attemptId: string | null;
  points: number;
  maxPoints: number;
}

async function topicNames(lang: Lang) {
  const rows = await db.select().from(topics);
  return new Map(rows.map((r) => [r.id, lang === "kz" ? r.nameKz : r.nameRu]));
}

/** Статус домашки у ученика по последней попытке с этим homeworkId. */
async function homeworkStatuses(homeworkIds: string[], studentIds: string[]) {
  if (!homeworkIds.length || !studentIds.length) return new Map<string, HomeworkStatus>();
  const tries = await db
    .select({ id: attempts.id, hw: attempts.homeworkId, userId: attempts.userId, finishedAt: attempts.finishedAt, startedAt: attempts.startedAt })
    .from(attempts)
    .where(and(inArray(attempts.homeworkId, homeworkIds), inArray(attempts.userId, studentIds)))
    .orderBy(desc(attempts.startedAt));
  const attemptIds = tries.map((t) => t.id);
  const pts = attemptIds.length
    ? await db
        .select({ attemptId: answers.attemptId, p: sql<number>`sum(${answers.points})`, m: sql<number>`sum(${answers.maxPoints})` })
        .from(answers)
        .where(inArray(answers.attemptId, attemptIds))
        .groupBy(answers.attemptId)
    : [];
  const hwRows = await db.select({ id: homework.id, dueAt: homework.dueAt }).from(homework).where(inArray(homework.id, homeworkIds));
  const due = new Map(hwRows.map((h) => [h.id, h.dueAt.getTime()]));

  const out = new Map<string, HomeworkStatus>();
  for (const hw of homeworkIds)
    for (const st of studentIds) {
      const mine = tries.filter((t) => t.hw === hw && t.userId === st);
      const finished = mine.find((t) => t.finishedAt);
      const last = finished ?? mine[0];
      const p = last ? pts.find((x) => x.attemptId === last.id) : undefined;
      let state: HomeworkStatus["state"] = "todo";
      if (finished) state = finished.finishedAt!.getTime() > due.get(hw)! ? "late" : "done";
      else if (mine.length) state = "started";
      out.set(`${hw}:${st}`, { state, attemptId: last?.id ?? null, points: Number(p?.p ?? 0), maxPoints: Number(p?.m ?? 0) });
    }
  return out;
}

export async function listHomeworkForStudent(studentId: string, curatorId: string | null, lang: Lang) {
  if (!curatorId) return [];
  const rows = await db.select().from(homework).where(eq(homework.curatorId, curatorId)).orderBy(asc(homework.dueAt));
  const names = await topicNames(lang);
  const st = await homeworkStatuses(
    rows.map((r) => r.id),
    [studentId],
  );
  return rows.map((h) => ({
    id: h.id,
    topicId: h.topicId,
    title: h.topicId ? (names.get(h.topicId) ?? h.topicId) : null,
    comment: h.comment,
    dueAt: h.dueAt.getTime(),
    status: st.get(`${h.id}:${studentId}`)!,
  }));
}

export async function listHomeworkForCurator(curatorId: string, lang: Lang) {
  const rows = await db.select().from(homework).where(eq(homework.curatorId, curatorId)).orderBy(desc(homework.dueAt));
  const students = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.curatorId, curatorId), eq(users.role, "student")))
    .orderBy(asc(users.name));
  const names = await topicNames(lang);
  const st = await homeworkStatuses(
    rows.map((r) => r.id),
    students.map((s) => s.id),
  );
  return rows.map((h) => ({
    id: h.id,
    title: h.topicId ? (names.get(h.topicId) ?? h.topicId) : null,
    comment: h.comment,
    dueAt: h.dueAt.getTime(),
    students: students.map((s) => ({ id: s.id, name: s.name ?? "—", status: st.get(`${h.id}:${s.id}`)! })),
  }));
}

export async function createHomework(curatorId: string, input: { topicId: string | null; dueAt: Date; comment: string | null }) {
  if (input.topicId) {
    const [tp] = await db.select({ id: topics.id }).from(topics).where(eq(topics.id, input.topicId)).limit(1);
    if (!tp) return null;
  }
  const id = crypto.randomUUID();
  await db.insert(homework).values({ id, curatorId, topicId: input.topicId, comment: input.comment, dueAt: input.dueAt, createdAt: new Date() });
  return id;
}

export async function deleteHomework(curatorId: string, id: string) {
  const [h] = await db
    .select({ id: homework.id })
    .from(homework)
    .where(and(eq(homework.id, id), eq(homework.curatorId, curatorId)))
    .limit(1);
  if (!h) return;
  await db.update(attempts).set({ homeworkId: null }).where(eq(attempts.homeworkId, id));
  await db.delete(homework).where(eq(homework.id, id));
}

/** Ученик начинает домашку: обычная тренировка (по теме или смешанная), помеченная homeworkId. */
export async function startHomework(studentId: string, curatorId: string | null, homeworkId: string): Promise<string | null> {
  if (!curatorId) return null;
  const [h] = await db
    .select()
    .from(homework)
    .where(and(eq(homework.id, homeworkId), eq(homework.curatorId, curatorId)))
    .limit(1);
  if (!h) return null;
  // Незаконченная попытка этой домашки — продолжаем её, а не создаём новую
  const [open] = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(and(eq(attempts.homeworkId, h.id), eq(attempts.userId, studentId), isNull(attempts.finishedAt)))
    .limit(1);
  if (open) return open.id;
  const id = await createAttempt(studentId, h.topicId ? { mode: "topic", topicId: h.topicId } : { mode: "mixed" });
  if (id) await db.update(attempts).set({ homeworkId: h.id }).where(eq(attempts.id, id));
  return id;
}

// ---------- эфиры ----------

/** Эфир виден ещё 2 часа после начала — пока идёт. */
const LIVE_VISIBLE_AFTER_START = 2 * 60 * 60 * 1000;

export async function upcomingLives(curatorId: string | null, limit = 5) {
  if (!curatorId) return [];
  const rows = await db
    .select()
    .from(lives)
    .where(and(eq(lives.curatorId, curatorId), gte(lives.startsAt, new Date(Date.now() - LIVE_VISIBLE_AFTER_START))))
    .orderBy(asc(lives.startsAt))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, title: r.title, startsAt: r.startsAt.getTime(), url: r.url }));
}

export async function createLive(curatorId: string, input: { title: string; startsAt: Date; url: string }) {
  await db.insert(lives).values({ id: crypto.randomUUID(), curatorId, ...input, createdAt: new Date() });
}

export async function deleteLive(curatorId: string, id: string) {
  await db.delete(lives).where(and(eq(lives.id, id), eq(lives.curatorId, curatorId)));
}

// ---------- сообщения куратора ----------

export async function createNote(curatorId: string, studentId: string, text: string): Promise<boolean> {
  const [s] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, studentId), eq(users.curatorId, curatorId)))
    .limit(1);
  if (!s) return false;
  await db.insert(notes).values({ id: crypto.randomUUID(), curatorId, studentId, text, createdAt: new Date() });
  return true;
}

export async function notesForStudent(studentId: string, limit = 20) {
  const rows = await db
    .select({ id: notes.id, text: notes.text, createdAt: notes.createdAt, readAt: notes.readAt, curator: users.name })
    .from(notes)
    .innerJoin(users, eq(notes.curatorId, users.id))
    .where(eq(notes.studentId, studentId))
    .orderBy(desc(notes.createdAt))
    .limit(limit);
  return rows.map((r) => ({ id: r.id, text: r.text, at: r.createdAt.getTime(), unread: !r.readAt, curator: r.curator ?? "" }));
}

export async function notesForPair(curatorId: string, studentId: string) {
  const rows = await db
    .select()
    .from(notes)
    .where(and(eq(notes.curatorId, curatorId), eq(notes.studentId, studentId)))
    .orderBy(desc(notes.createdAt))
    .limit(20);
  return rows.map((r) => ({ id: r.id, text: r.text, at: r.createdAt.getTime(), read: Boolean(r.readAt) }));
}

export async function markNotesRead(studentId: string) {
  await db
    .update(notes)
    .set({ readAt: new Date() })
    .where(and(eq(notes.studentId, studentId), isNull(notes.readAt)));
}

// ---------- рейтинг недели ----------

/** Только имя — фамилию и email в рейтинге не показываем. */
const firstName = (n: string | null) => (n ?? "").trim().split(/\s+/)[0] || "—";

/**
 * Рейтинг группы куратора за неделю (с понедельника по Алматы): баллы за верные ответы.
 * Группа — ученики одного куратора. Без куратора рейтинга нет.
 */
export async function weeklyRating(curatorId: string, meId: string | null) {
  const group = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.curatorId, curatorId), eq(users.role, "student")));
  if (!group.length) return [];
  const from = new Date(weekStart());
  const pts = await db
    .select({ userId: answers.userId, p: sql<number>`sum(${answers.points})`, n: sql<number>`count(*)` })
    .from(answers)
    .where(and(inArray(answers.userId, group.map((g) => g.id)), gte(answers.answeredAt, from)))
    .groupBy(answers.userId);
  return group
    .map((g) => {
      const r = pts.find((x) => x.userId === g.id);
      return { id: g.id, name: firstName(g.name), points: Number(r?.p ?? 0), answered: Number(r?.n ?? 0), me: g.id === meId };
    })
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
}

// ---------- прогноз балла ----------

export const ENT_MAX = 50;
export const FORECAST_MIN_ANSWERS = 20;

/**
 * Грубая оценка балла по профильной математике (из 50).
 * Каждая тема весит одинаково; точность — по последнему ответу на каждую задачу.
 * Темы, которые ученик ещё не решал, считаются как 0 — прогноз не завышаем.
 */
export async function scoreForecast(userId: string | null) {
  if (!userId) return { ready: false as const, answered: 0, need: FORECAST_MIN_ANSWERS };
  const rows = await db
    .select({ q: answers.questionId, ok: answers.isCorrect, topic: questions.topicId })
    .from(answers)
    .innerJoin(questions, eq(answers.questionId, questions.id))
    .where(eq(answers.userId, userId))
    .orderBy(desc(answers.answeredAt));
  const last = new Map<string, { ok: boolean; topic: string }>();
  for (const r of rows) if (!last.has(r.q)) last.set(r.q, { ok: r.ok, topic: r.topic });

  const answered = last.size;
  if (answered < FORECAST_MIN_ANSWERS) return { ready: false as const, answered, need: FORECAST_MIN_ANSWERS - answered };

  const allTopics = await db.select({ id: topics.id }).from(topics);
  const qCount = await db.select({ topic: questions.topicId, n: sql<number>`count(*)` }).from(questions).groupBy(questions.topicId);
  const acc = allTopics.map((tp) => {
    const res = [...last.values()].filter((v) => v.topic === tp.id).map((v) => v.ok);
    return topicMastery(Number(qCount.find((q) => q.topic === tp.id)?.n ?? 0), res).accuracy;
  });
  const covered = acc.filter((a) => a !== null).length;
  const score = forecastScore(acc, ENT_MAX);
  return { ready: true as const, answered, score, covered, topics: allTopics.length };
}

// ---------- заявки ----------

export type LeadInput = { name: string; phone: string; grade: "9" | "10" | "11" | "graduate"; plan: "starter" | "pro" | "vip" | "unsure"; lang: Lang };

export async function createLead(input: LeadInput) {
  await db.insert(leads).values({ id: crypto.randomUUID(), ...input, createdAt: new Date() });
}

export async function listLeads(limit = 100) {
  return db.select().from(leads).orderBy(desc(leads.createdAt)).limit(limit);
}

export async function markLeadHandled(id: string) {
  await db
    .update(leads)
    .set({ handledAt: new Date() })
    .where(and(eq(leads.id, id), isNull(leads.handledAt)));
}

export async function unhandledLeadCount() {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(leads).where(isNull(leads.handledAt));
  return Number(r?.n ?? 0);
}

/** Есть ли у ученика непрочитанные сообщения — для точки в меню. */
export async function hasUnreadNotes(studentId: string) {
  const [r] = await db
    .select({ id: notes.id })
    .from(notes)
    .where(and(eq(notes.studentId, studentId), isNull(notes.readAt), isNotNull(notes.text)))
    .limit(1);
  return Boolean(r);
}
