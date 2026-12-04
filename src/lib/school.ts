import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Role } from "@/lib/db/schema";
import { type DictKey, formatDate, formatDateTime, type Lang, t } from "@/lib/i18n";
import { mailEnabled, publicUrl, sendMail } from "@/lib/mail";
import { unseenPaymentDecisions } from "@/lib/payments";
import { topicMastery, type TopicMastery } from "@/lib/mastery";
import { examConfig } from "@/lib/ent-exam-spec";
import { createAttempt, getSubjects, getTopicsOverview, PROFILE_SUBJECT } from "@/lib/practice";
import { getLesson } from "@/lib/reference-data";
import { can } from "@/lib/plans";
import { getTier, studentsWithActivePro } from "@/lib/subscriptions";

import { getEnv } from "@/lib/env";
import { sendToChat, telegramEnabled, unlinkChat } from "@/lib/telegram";
import {
  clampTaskCount,
  forecastScore,
  HOMEWORK_NEW_MS,
  isNewHomework,
  lessonStatus,
  REMINDER_HOMEWORK_WINDOW,
  REMINDER_LIVE_WINDOW,
  weekStart,
  type LessonStatus,
} from "@/lib/school-rules";

/** Куратор, домашки, эфиры, чат и рейтинг — с тарифа Pro. Куратор-аккаунт подписку не требует (staff). */
async function hasProFor(userId: string | null): Promise<boolean> {
  return can(await getTier(userId), "pro");
}

export type { LessonStatus };

const { users, topics, questions, attempts, answers, lessonProgress, homework, homeworkStudents, lives, notes, leads, reminders, REMINDER_KINDS, telegramLinks, telegramNotices } =
  schema;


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

/** Кому выдана каждая индивидуальная домашка: homeworkId → studentId[]. Для allStudents = true список не нужен. */
async function assigneesOf(homeworkIds: string[]) {
  const map = new Map<string, Set<string>>();
  if (!homeworkIds.length) return map;
  const rows = await db.select().from(homeworkStudents).where(inArray(homeworkStudents.homeworkId, homeworkIds));
  for (const r of rows) {
    if (!map.has(r.homeworkId)) map.set(r.homeworkId, new Set());
    map.get(r.homeworkId)!.add(r.studentId);
  }
  return map;
}

/**
 * Домашки ученика. Ученику без Pro их не показываем; куратору (viewer = "curator") — всегда, только для чтения.
 */
export async function listHomeworkForStudent(studentId: string, curatorId: string | null, lang: Lang, viewer: Role = "student") {
  if (!curatorId) return [];
  if (viewer === "student" && !(await hasProFor(studentId))) return [];
  const rows = await db.select().from(homework).where(eq(homework.curatorId, curatorId)).orderBy(asc(homework.dueAt));
  const assignees = await assigneesOf(rows.map((r) => r.id));
  const mine = rows.filter((h) => h.allStudents || assignees.get(h.id)?.has(studentId));
  const names = await topicNames(lang);
  const st = await homeworkStatuses(
    mine.map((r) => r.id),
    [studentId],
  );
  return mine.map((h) => ({
    id: h.id,
    topicId: h.topicId,
    title: h.topicId ? (names.get(h.topicId) ?? h.topicId) : null,
    comment: h.comment,
    dueAt: h.dueAt.getTime(),
    createdAt: h.createdAt.getTime(),
    taskCount: clampTaskCount(h.taskCount),
    status: st.get(`${h.id}:${studentId}`)!,
  }));
}

/** Ученики куратора (для выбора в домашке). */
export async function studentsOf(curatorId: string) {
  return db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.curatorId, curatorId), eq(users.role, "student")))
    .orderBy(asc(users.name));
}

export async function listHomeworkForCurator(curatorId: string, lang: Lang) {
  const rows = await db.select().from(homework).where(eq(homework.curatorId, curatorId)).orderBy(desc(homework.dueAt));
  const students = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.curatorId, curatorId), eq(users.role, "student")))
    .orderBy(asc(users.name));
  const assignees = await assigneesOf(rows.map((r) => r.id));
  const names = await topicNames(lang);
  const st = await homeworkStatuses(
    rows.map((r) => r.id),
    students.map((s) => s.id),
  );
  return rows.map((h) => {
    // Индивидуальная домашка считается только по назначенным ученикам
    const group = h.allStudents ? students : students.filter((s) => assignees.get(h.id)?.has(s.id));
    return {
      id: h.id,
      title: h.topicId ? (names.get(h.topicId) ?? h.topicId) : null,
      comment: h.comment,
      dueAt: h.dueAt.getTime(),
      taskCount: clampTaskCount(h.taskCount),
      individual: !h.allStudents,
      students: group.map((s) => ({ id: s.id, name: s.name ?? "—", status: st.get(`${h.id}:${s.id}`)! })),
    };
  });
}

export type CreateHomeworkResult = { ok: true; id: string } | { ok: false; reason: "topic" | "nobody" };

/**
 * Выдать домашку. studentIds = null — всем ученикам куратора; массив — только этим (чужие ученики отбрасываются).
 */
export async function createHomework(
  curatorId: string,
  input: { topicId: string | null; dueAt: Date; comment: string | null; taskCount: number | null; studentIds: string[] | null },
): Promise<CreateHomeworkResult> {
  if (input.topicId) {
    const [tp] = await db.select({ id: topics.id }).from(topics).where(eq(topics.id, input.topicId)).limit(1);
    if (!tp) return { ok: false, reason: "topic" };
  }
  // Новую домашку выдаём только ученикам с действующим тарифом Pro: у кого тариф закончился — read-only.
  const own = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.curatorId, curatorId), eq(users.role, "student")));
  const active = await studentsWithActivePro(own.map((o) => o.id));
  // «Всем» = всем своим ученикам с активным тарифом (список фиксируется сейчас)
  const picked = input.studentIds ? [...new Set(input.studentIds)].filter((id) => active.has(id) && own.some((o) => o.id === id)) : [...active];
  if (!picked.length) return { ok: false, reason: "nobody" };
  const id = crypto.randomUUID();
  await db.insert(homework).values({
    id,
    curatorId,
    topicId: input.topicId,
    comment: input.comment,
    dueAt: input.dueAt,
    createdAt: new Date(),
    allStudents: false,
    taskCount: clampTaskCount(input.taskCount),
  });
  if (picked.length) await db.insert(homeworkStudents).values(picked.map((studentId) => ({ homeworkId: id, studentId })));
  return { ok: true, id };
}

export async function deleteHomework(curatorId: string, id: string) {
  const [h] = await db
    .select({ id: homework.id })
    .from(homework)
    .where(and(eq(homework.id, id), eq(homework.curatorId, curatorId)))
    .limit(1);
  if (!h) return;
  await db.update(attempts).set({ homeworkId: null }).where(eq(attempts.homeworkId, id));
  await db.delete(homeworkStudents).where(eq(homeworkStudents.homeworkId, id));
  await db.delete(homework).where(eq(homework.id, id));
}

/** Может ли ученик делать эту домашку: всем — да, индивидуальной — только назначенным. */
async function canDoHomework(studentId: string, h: typeof homework.$inferSelect): Promise<boolean> {
  if (h.allStudents) return true;
  const [row] = await db
    .select({ s: homeworkStudents.studentId })
    .from(homeworkStudents)
    .where(and(eq(homeworkStudents.homeworkId, h.id), eq(homeworkStudents.studentId, studentId)))
    .limit(1);
  return Boolean(row);
}

/** Ученик начинает домашку: обычная тренировка (по теме или смешанная), помеченная homeworkId. */
export async function startHomework(studentId: string, curatorId: string | null, homeworkId: string): Promise<string | null> {
  if (!curatorId || !(await hasProFor(studentId))) return null;
  const [h] = await db
    .select()
    .from(homework)
    .where(and(eq(homework.id, homeworkId), eq(homework.curatorId, curatorId)))
    .limit(1);
  if (!h || !(await canDoHomework(studentId, h))) return null;
  // Незаконченная попытка этой домашки — продолжаем её, а не создаём новую
  const [open] = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(and(eq(attempts.homeworkId, h.id), eq(attempts.userId, studentId), isNull(attempts.finishedAt)))
    .limit(1);
  if (open) return open.id;
  const id = await createAttempt(studentId, {
    mode: h.topicId ? "topic" : "mixed",
    topicId: h.topicId ?? undefined,
    size: clampTaskCount(h.taskCount),
  });
  if (id) await db.update(attempts).set({ homeworkId: h.id }).where(eq(attempts.id, id));
  return id;
}

/** Ученики, которым домашка ещё не сдана (для напоминаний). */
async function studentsOwing(h: typeof homework.$inferSelect): Promise<string[]> {
  const students = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.curatorId, h.curatorId), eq(users.role, "student")));
  const assignees = h.allStudents ? null : (await assigneesOf([h.id])).get(h.id);
  const group = students.map((s) => s.id).filter((id) => !assignees || assignees.has(id));
  const st = await homeworkStatuses([h.id], group);
  return group.filter((id) => {
    const s = st.get(`${h.id}:${id}`)?.state;
    return s !== "done" && s !== "late";
  });
}

// ---------- эфиры ----------

/** Эфир виден ещё 2 часа после начала — пока идёт. */
const LIVE_VISIBLE_AFTER_START = 2 * 60 * 60 * 1000;

/** forStudentId — кому показываем эфиры (ученику без Pro не показываем); без него — список куратора. */
export async function upcomingLives(curatorId: string | null, limit = 5, forStudentId?: string) {
  if (!curatorId) return [];
  if (forStudentId && !(await hasProFor(forStudentId))) return [];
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

// ---------- чат куратора и ученика ----------

export interface ChatMe {
  id: string;
  role: Role;
  curatorId: string | null;
}

/**
 * Отправить сообщение в пару «куратор — ученик». Куратор пишет только своему ученику,
 * ученик — только своему куратору. Чужая пара не получает ничего.
 */
export async function sendChatMessage(me: ChatMe, studentIdForCurator: string | null, text: string): Promise<boolean> {
  // Чат пары — функция Pro у ученика, с любой стороны
  const studentId = me.role === "curator" ? studentIdForCurator : me.id;
  if (!studentId || !(await hasProFor(studentId))) return false;
  if (me.role === "curator") {
    if (!studentIdForCurator) return false;
    const [s] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, studentIdForCurator), eq(users.curatorId, me.id), eq(users.role, "student")))
      .limit(1);
    if (!s) return false;
    await db.insert(notes).values({ id: crypto.randomUUID(), curatorId: me.id, studentId: s.id, text, sender: "curator", createdAt: new Date() });
    return true;
  }
  if (!me.curatorId) return false;
  const [c] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, me.curatorId), eq(users.role, "curator"), isNull(users.disabledAt)))
    .limit(1);
  if (!c) return false;
  await db.insert(notes).values({ id: crypto.randomUUID(), curatorId: c.id, studentId: me.id, text, sender: "student", createdAt: new Date() });
  return true;
}

export interface ChatMessage {
  id: string;
  text: string;
  at: number;
  /** Написал тот, кто смотрит чат */
  mine: boolean;
  /** Прочитал получатель */
  read: boolean;
}

/** Последние сообщения пары, от старых к новым. */
export async function chatMessages(curatorId: string, studentId: string, viewer: Role, limit = 50): Promise<ChatMessage[]> {
  if (viewer === "student" && !(await hasProFor(studentId))) return [];
  const rows = await db
    .select()
    .from(notes)
    .where(and(eq(notes.curatorId, curatorId), eq(notes.studentId, studentId)))
    // rowid — тай-брейк: два сообщения в одну миллисекунду должны идти в порядке записи
    .orderBy(desc(notes.createdAt), desc(sql`${notes}.rowid`))
    .limit(limit);
  return rows
    .reverse()
    .map((r) => ({ id: r.id, text: r.text, at: r.createdAt.getTime(), mine: r.sender === viewer, read: Boolean(r.readAt) }));
}

/** Отметить сообщения собеседника прочитанными. Свои собственные не трогаем. */
export async function markChatRead(curatorId: string, studentId: string, reader: Role) {
  await db
    .update(notes)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notes.curatorId, curatorId),
        eq(notes.studentId, studentId),
        eq(notes.sender, reader === "student" ? "curator" : "student"),
        isNull(notes.readAt),
      ),
    );
}

/** Непрочитанные сообщения для меню: у ученика — от куратора, у куратора — от всех учеников. */
export async function unreadChatCount(me: ChatMe): Promise<number> {
  if (me.role === "student" && !(await hasProFor(me.id))) return 0;
  const where =
    me.role === "student"
      ? and(eq(notes.studentId, me.id), eq(notes.sender, "curator"), isNull(notes.readAt))
      : and(eq(notes.curatorId, me.id), eq(notes.sender, "student"), isNull(notes.readAt));
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(notes).where(where);
  return Number(r?.n ?? 0);
}

/** Последнее сообщение куратора ученику — для карточки на главной. */
export async function latestCuratorNote(studentId: string) {
  if (!(await hasProFor(studentId))) return null;
  const [r] = await db
    .select({ id: notes.id, text: notes.text, createdAt: notes.createdAt, readAt: notes.readAt, curator: users.name })
    .from(notes)
    .innerJoin(users, eq(notes.curatorId, users.id))
    .where(and(eq(notes.studentId, studentId), eq(notes.sender, "curator")))
    .orderBy(desc(notes.createdAt), desc(sql`${notes}.rowid`))
    .limit(1);
  return r ? { id: r.id, text: r.text, at: r.createdAt.getTime(), unread: !r.readAt, curator: r.curator ?? "" } : null;
}

/** Сколько непрочитанных от каждого ученика — точка у имени в списке учеников. */
export async function unreadFromStudents(curatorId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({ studentId: notes.studentId, n: sql<number>`count(*)` })
    .from(notes)
    .where(and(eq(notes.curatorId, curatorId), eq(notes.sender, "student"), isNull(notes.readAt)))
    .groupBy(notes.studentId);
  return new Map(rows.map((r) => [r.studentId, Number(r.n)]));
}

// ---------- центр уведомлений ----------

/** Уведомления: непрочитанные сообщения, новые домашки и напоминания от cron. attention — требует внимания (точка в меню). */
export type AppNotification =
  | { kind: "messages"; count: number; href: string; attention: true }
  | { kind: "payment"; paymentId: string; status: "paid" | "rejected" | "refunded"; plan: "starter" | "pro" | "vip"; endsAt: number | null; reason: string | null; attention: true }
  | { kind: "homework"; homeworkId: string; title: string | null; dueAt: number; attention: true }
  | {
      kind: "reminder";
      reminderId: string;
      reminderKind: (typeof REMINDER_KINDS)[number];
      title: string | null;
      eventAt: number;
      url: string | null;
      unread: boolean;
      attention: boolean;
    };

const REMINDER_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export async function listNotifications(me: ChatMe, lang: Lang): Promise<AppNotification[]> {
  const out: AppNotification[] = [];
  const now = Date.now();
  const unread = await unreadChatCount(me);
  if (unread > 0) out.push({ kind: "messages", count: unread, href: me.role === "curator" ? "/curator" : "/me#chat", attention: true });
  if (me.role !== "student") return out;

  // Решения по оплате, которые ученик ещё не видел (подтверждена, отклонена, возврат)
  for (const p of await unseenPaymentDecisions(me.id)) {
    out.push({
      kind: "payment",
      paymentId: p.id,
      status: p.status as "paid" | "rejected" | "refunded",
      plan: p.plan,
      endsAt: p.status === "paid" ? await paidUntil(p.subscriptionId) : null,
      reason: p.rejectReason,
      attention: true,
    });
  }

  const hw = await listHomeworkForStudent(me.id, me.curatorId, lang);
  const openHw = new Map(hw.map((h) => [h.id, h]));
  for (const h of hw) {
    const open = h.status.state === "todo" || h.status.state === "started";
    if (open && isNewHomework(now, h.createdAt, h.dueAt)) out.push({ kind: "homework", homeworkId: h.id, title: h.title, dueAt: h.dueAt, attention: true });
  }

  const rows = await db
    .select()
    .from(reminders)
    .where(and(eq(reminders.userId, me.id), gte(reminders.createdAt, new Date(now - REMINDER_KEEP_MS))))
    .orderBy(desc(reminders.eventAt));
  for (const r of rows) {
    // Домашка сдана — напоминание больше не нужно; домашки, которой у ученика нет, тоже
    if (r.kind === "homework_24h") {
      const h = openHw.get(r.refId);
      if (!h || (h.status.state !== "todo" && h.status.state !== "started")) continue;
    }
    const names = r.kind === "homework_24h" ? (openHw.get(r.refId)?.title ?? null) : r.title;
    const isUnread = r.readAt === null;
    out.push({
      kind: "reminder",
      reminderId: r.id,
      reminderKind: r.kind,
      title: names,
      eventAt: r.eventAt.getTime(),
      url: r.url,
      unread: isUnread,
      attention: isUnread,
    });
  }
  return out;
}

async function paidUntil(subscriptionId: string | null): Promise<number | null> {
  if (!subscriptionId) return null;
  const [sub] = await db.select({ endsAt: schema.subscriptions.endsAt }).from(schema.subscriptions).where(eq(schema.subscriptions.id, subscriptionId)).limit(1);
  return sub ? sub.endsAt.getTime() : null;
}

/** Открыл центр уведомлений — напоминания прочитаны. */
export async function markRemindersRead(userId: string) {
  await db
    .update(reminders)
    .set({ readAt: new Date() })
    .where(and(eq(reminders.userId, userId), isNull(reminders.readAt)));
}

// ---------- напоминания (cron) ----------

const REMINDER_BATCH = 200;
const REMINDER_TEXT: Record<(typeof REMINDER_KINDS)[number], [DictKey, DictKey]> = {
  homework_24h: ["homeworkReminderSubject", "homeworkReminderBody"],
  live_1h: ["liveReminderSubject", "liveReminderBody"],
};

/**
 * Напоминания: домашка за сутки до срока тем, кто не сдал, и эфир за час — всем ученикам куратора.
 * Запись в reminders создаётся всегда (дедупликация по kind+refId+userId). Письмо — только если
 * настроена почта и адрес подтверждён; отправленное помечаем emailedAt, второй раз не шлём.
 */
export async function sendReminders(now = Date.now()): Promise<{ created: number; emailed: number }> {
  const hwRows = await db
    .select()
    .from(homework)
    .where(and(gt(homework.dueAt, new Date(now)), lte(homework.dueAt, new Date(now + REMINDER_HOMEWORK_WINDOW))));
  for (const h of hwRows) {
    const owing = await studentsOwing(h);
    for (const id of owing)
      await db
        .insert(reminders)
        .values({ id: crypto.randomUUID(), userId: id, kind: "homework_24h", refId: h.id, topicId: h.topicId, eventAt: h.dueAt, createdAt: new Date(now) })
        .onConflictDoNothing();
  }

  const liveRows = await db
    .select()
    .from(lives)
    .where(and(gt(lives.startsAt, new Date(now)), lte(lives.startsAt, new Date(now + REMINDER_LIVE_WINDOW))));
  for (const l of liveRows) {
    const students = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.curatorId, l.curatorId), eq(users.role, "student")));
    for (const s of students)
      await db
        .insert(reminders)
        .values({ id: crypto.randomUUID(), userId: s.id, kind: "live_1h", refId: l.id, title: l.title, url: l.url, eventAt: l.startsAt, createdAt: new Date(now) })
        .onConflictDoNothing();
  }

  const emailed = mailEnabled() ? await emailPending(now) : 0;
  return { created: hwRows.length + liveRows.length, emailed };
}

/** Письма по напоминаниям, которые ещё не отправлены. Только подтверждённый адрес и событие ещё не наступило. */
async function emailPending(now: number): Promise<number> {
  const rows = await db
    .select({ r: reminders, email: users.email })
    .from(reminders)
    .innerJoin(users, eq(reminders.userId, users.id))
    .where(
      and(
        isNull(reminders.emailedAt),
        gt(reminders.eventAt, new Date(now)),
        isNotNull(users.email),
        isNotNull(users.emailVerifiedAt),
        isNull(users.disabledAt),
      ),
    )
    .limit(REMINDER_BATCH);
  let sent = 0;
  for (const { r, email } of rows) {
    if (!email) continue;
    const [subjectKey, bodyKey] = REMINDER_TEXT[r.kind];
    // Текст двуязычный: казахский, потом русский
    const subject = `${t("kz", subjectKey)} · ${t("ru", subjectKey)}`;
    const body = `${t("kz", bodyKey)}\n\n${t("ru", bodyKey)}\n\n${publicUrl("/")}\n\n${t("kz", "mailFooter")}\n${t("ru", "mailFooter")}`;
    if (await sendMail(email, subject, body)) {
      await db.update(reminders).set({ emailedAt: new Date() }).where(eq(reminders.id, r.id));
      sent++;
    }
  }
  return sent;
}

// ---------- Telegram: исходящие уведомления ученику ----------

const TG_BATCH = 200;
const TG_MESSAGE_BUCKET_MS = 30 * 60 * 1000;

/** Ученики с привязанным Telegram: id → чат, язык, куратор. */
async function telegramStudents() {
  const rows = await db
    .select({ id: users.id, chatId: telegramLinks.chatId, lang: telegramLinks.lang, curatorId: users.curatorId })
    .from(telegramLinks)
    .innerJoin(users, eq(telegramLinks.userId, users.id))
    .where(and(eq(users.role, "student"), isNull(users.disabledAt)));
  return new Map(rows.map((r) => [r.id, { chatId: r.chatId, lang: r.lang as Lang, curatorId: r.curatorId }]));
}

/**
 * Рассылка уведомлений в Telegram. Каждое уведомление — один раз (telegram_notices).
 * Сообщение куратора — не чаще раза в 30 минут на ученика. Текст сообщения не передаём: только «напиши на сайте».
 * Бот заблокирован или чата нет — привязку снимаем. Вызывается из cron после напоминаний.
 */
export async function dispatchTelegram(now = Date.now()): Promise<{ sent: number }> {
  if (!telegramEnabled()) return { sent: 0 };
  const students = await telegramStudents();
  if (!students.size) return { sent: 0 };
  const env = getEnv();
  const siteLine = env.APP_URL ? `\n${env.APP_URL}` : "";
  let sent = 0;

  const send = async (kind: string, refId: string, userId: string, text: (lang: Lang) => string) => {
    const st = students.get(userId);
    if (!st || sent >= TG_BATCH) return;
    const [seen] = await db
      .select({ k: telegramNotices.kind })
      .from(telegramNotices)
      .where(and(eq(telegramNotices.kind, kind), eq(telegramNotices.refId, refId), eq(telegramNotices.userId, userId)))
      .limit(1);
    if (seen) return;
    const r = await sendToChat(st.chatId, text(st.lang) + siteLine);
    if (r.status === "blocked") {
      await unlinkChat(st.chatId);
      students.delete(userId);
      return;
    }
    if (r.status !== "ok") return; // временная ошибка — попробуем в следующий запуск
    await db.insert(telegramNotices).values({ kind, refId, userId, sentAt: new Date(now) }).onConflictDoNothing();
    sent++;
  };

  const ids = [...students.keys()];
  const names = { ru: await topicNames("ru"), kz: await topicNames("kz") };
  const titleOf = (topicId: string | null, lang: Lang) => (topicId ? (names[lang].get(topicId) ?? topicId) : t(lang, "hwMixed"));

  // 1. Новые домашки: выданы за последние 3 дня, срок ещё не прошёл
  const fresh = await db
    .select()
    .from(homework)
    .where(and(gte(homework.createdAt, new Date(now - HOMEWORK_NEW_MS)), gt(homework.dueAt, new Date(now))));
  for (const h of fresh) {
    const assignees = h.allStudents ? null : (await assigneesOf([h.id])).get(h.id);
    const targets = ids.filter((id) => students.get(id)!.curatorId === h.curatorId && (!assignees || assignees.has(id)));
    const open = await openHomeworkFor(h.id, targets);
    for (const id of targets) {
      if (!open.has(id)) continue;
      await send("homework_new", h.id, id, (lang) => t(lang, "tgNewHw", { title: titleOf(h.topicId, lang), date: formatDate(h.dueAt.getTime(), lang) }));
    }
  }

  // 2. Напоминания, которые создал cron: срок домашки через сутки и эфир через час
  const rem = await db
    .select()
    .from(reminders)
    .where(and(gt(reminders.eventAt, new Date(now)), inArray(reminders.userId, ids)));
  for (const r of rem) {
    if (r.kind === "homework_24h") {
      const open = await openHomeworkFor(r.refId, [r.userId]);
      if (!open.has(r.userId)) continue;
      await send("homework_24h", r.refId, r.userId, (lang) => t(lang, "tgHw24", { title: titleOf(r.topicId, lang) }));
    } else {
      await send("live_1h", r.refId, r.userId, (lang) =>
        t(lang, "tgLive", { title: r.title ?? "", date: formatDateTime(r.eventAt.getTime(), lang) }),
      );
    }
  }

  // 3. Непрочитанные сообщения куратора за сутки: одно уведомление на ученика в каждые 30 минут
  const msgs = await db
    .select({ studentId: notes.studentId })
    .from(notes)
    .where(and(eq(notes.sender, "curator"), isNull(notes.readAt), gt(notes.createdAt, new Date(now - 24 * 3600_000)), inArray(notes.studentId, ids)))
    .groupBy(notes.studentId);
  const bucket = String(Math.floor(now / TG_MESSAGE_BUCKET_MS));
  for (const m of msgs) await send("message", bucket, m.studentId, (lang) => t(lang, "tgMessage"));

  return { sent };
}

/** Из списка учеников — кто ещё не сдал домашку (todo или started). */
async function openHomeworkFor(homeworkId: string, studentIds: string[]): Promise<Set<string>> {
  const st = await homeworkStatuses([homeworkId], studentIds);
  return new Set(studentIds.filter((id) => {
    const s = st.get(`${homeworkId}:${id}`)?.state;
    return s === "todo" || s === "started";
  }));
}

// ---------- рейтинг недели ----------

/** Только имя — фамилию и email в рейтинге не показываем. */
const firstName = (n: string | null) => (n ?? "").trim().split(/\s+/)[0] || "—";

/**
 * Рейтинг группы куратора за неделю (с понедельника по Алматы): баллы за верные ответы.
 * Группа — ученики одного куратора. Без куратора рейтинга нет.
 */
export async function weeklyRating(curatorId: string, meId: string | null) {
  if (!(await hasProFor(meId))) return [];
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

export const FORECAST_MIN_ANSWERS = 20;

/**
 * Грубая оценка балла по одному предмету: профиль из 50, грамотность из 10.
 * Каждая тема весит одинаково; точность — по последнему ответу на каждую задачу.
 * Темы, которые ученик ещё не решал, считаются как 0 — прогноз не завышаем.
 * Учитываются только темы и ответы выбранного предмета.
 */
export async function scoreForecast(userId: string | null, subjectId: string = PROFILE_SUBJECT) {
  const max = examConfig(subjectId).max;
  if (!userId) return { ready: false as const, answered: 0, need: FORECAST_MIN_ANSWERS, max };
  const rows = await db
    .select({ q: answers.questionId, ok: answers.isCorrect, topic: questions.topicId })
    .from(answers)
    .innerJoin(questions, eq(answers.questionId, questions.id))
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(and(eq(answers.userId, userId), eq(topics.subjectId, subjectId)))
    .orderBy(desc(answers.answeredAt));
  const last = new Map<string, { ok: boolean; topic: string }>();
  for (const r of rows) if (!last.has(r.q)) last.set(r.q, { ok: r.ok, topic: r.topic });

  const answered = last.size;
  if (answered < FORECAST_MIN_ANSWERS) return { ready: false as const, answered, need: FORECAST_MIN_ANSWERS - answered, max };

  const subjectTopics = await db.select({ id: topics.id }).from(topics).where(eq(topics.subjectId, subjectId));
  const qCount = await db
    .select({ topic: questions.topicId, n: sql<number>`count(*)` })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(eq(topics.subjectId, subjectId))
    .groupBy(questions.topicId);
  const acc = subjectTopics.map((tp) => {
    const res = [...last.values()].filter((v) => v.topic === tp.id).map((v) => v.ok);
    return topicMastery(Number(qCount.find((q) => q.topic === tp.id)?.n ?? 0), res).accuracy;
  });
  const covered = acc.filter((a) => a !== null).length;
  const score = forecastScore(acc, max);
  return { ready: true as const, answered, score, covered, topics: subjectTopics.length, max };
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
