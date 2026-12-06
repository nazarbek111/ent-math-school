import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { visibleStatuses } from "@/lib/content-status";
import { examConfig } from "@/lib/ent-exam-spec";
import { forecastAt, subjectProgress, type Forecast, type TopicForecast } from "@/lib/forecast";
import { insertAttempt, lastResults, PROFILE_SUBJECT } from "@/lib/practice";
import {
  almatyDateKey,
  bandOf,
  composeDailyTask,
  composeDiagnostic,
  dayDiff,
  PROFILE_SECTION_ORDER,
  streakDays,
  validatePlanInput,
  weakestTopics,
  type Band,
  type PoolItem,
} from "@/lib/plan-rules";
import { forecastScore } from "@/lib/school-rules";

const { studyPlans, planDays, attempts, answers, questions, topics } = schema;

/** Предметы, для которых есть план. Диагностика — только по профилю (её разделы — по спецификации профиля). */
export const PLAN_SUBJECTS = ["math", "literacy"] as const;
export type PlanSubject = (typeof PLAN_SUBJECTS)[number];

export function isPlanSubject(v: string | null | undefined): v is PlanSubject {
  return v === "math" || v === "literacy";
}

export interface StudyPlanRow {
  userId: string;
  subjectId: string;
  examDate: string | null;
  targetScore: number | null;
  diagnosticDoneAt: Date | null;
  diagnosticSkippedAt: Date | null;
}

/** Обратный отсчёт до ЕНТ и цель для шапки и сайдбара: одна строка плана, без прогноза (дешёвый запрос). */
export async function examCountdown(userId: string, now = Date.now()): Promise<{ daysLeft: number | null; targetScore: number | null }> {
  const plan = await readPlan(userId, PROFILE_SUBJECT);
  return {
    daysLeft: plan?.examDate ? Math.max(0, dayDiff(almatyDateKey(now), plan.examDate)) : null,
    targetScore: plan?.targetScore ?? null,
  };
}

export async function readPlan(userId: string, subjectId: string): Promise<StudyPlanRow | null> {
  const [row] = await db
    .select()
    .from(studyPlans)
    .where(and(eq(studyPlans.userId, userId), eq(studyPlans.subjectId, subjectId)))
    .limit(1);
  return row ?? null;
}

/** Строка плана нужна, чтобы помнить решение по диагностике, даже если дату ещё не ввели. */
async function ensurePlanRow(userId: string, subjectId: string, now: number): Promise<void> {
  await db
    .insert(studyPlans)
    .values({ userId, subjectId, createdAt: new Date(now), updatedAt: new Date(now) })
    .onConflictDoNothing();
}

/** Сохранить дату ЕНТ и цель. Дата — по Алматы, не раньше завтра и не дальше года. */
export async function savePlanDates(
  userId: string,
  subjectId: string,
  input: { examDate: string; targetScore: number },
  now = Date.now(),
): Promise<"date" | "target" | null> {
  const err = validatePlanInput({ ...input, max: examConfig(subjectId).max, today: almatyDateKey(now) });
  if (err) return err;
  await ensurePlanRow(userId, subjectId, now);
  await db
    .update(studyPlans)
    .set({ examDate: input.examDate, targetScore: input.targetScore, updatedAt: new Date(now) })
    .where(and(eq(studyPlans.userId, userId), eq(studyPlans.subjectId, subjectId)));
  return null;
}

/** Диагностика: состав — по 2 задания на раздел (20). Незакрытая попытка открывается снова. */
export async function startDiagnostic(userId: string, now = Date.now()): Promise<string | null> {
  await ensurePlanRow(userId, PROFILE_SUBJECT, now);
  const plan = await readPlan(userId, PROFILE_SUBJECT);
  if (!plan || plan.diagnosticDoneAt || plan.diagnosticSkippedAt) return null;

  const [open] = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), eq(attempts.mode, "diagnostic"), isNull(attempts.finishedAt)))
    .limit(1);
  if (open) return open.id;

  const pool = await dailyPool(PROFILE_SUBJECT);
  const { ids } = composeDiagnostic(pool, `diag:${userId}:${almatyDateKey(now)}`);
  if (!ids.length) return null;
  return insertAttempt(userId, { mode: "diagnostic", subjectId: PROFILE_SUBJECT, questionIds: ids }, new Date(now));
}

export async function skipDiagnostic(userId: string, now = Date.now()): Promise<void> {
  await ensurePlanRow(userId, PROFILE_SUBJECT, now);
  await db
    .update(studyPlans)
    .set({ diagnosticSkippedAt: new Date(now), updatedAt: new Date(now) })
    .where(
      and(eq(studyPlans.userId, userId), eq(studyPlans.subjectId, PROFILE_SUBJECT), isNull(studyPlans.diagnosticDoneAt)),
    );
}

/** Банк предмета с темой — для составления задания дня и диагностики. Только видимые статусы. */
async function dailyPool(subjectId: string): Promise<PoolItem[]> {
  const rows = await db
    .select({ id: questions.id, topicId: questions.topicId, sectionRu: topics.sectionRu, difficulty: questions.difficulty })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(and(eq(topics.subjectId, subjectId), inArray(questions.status, visibleStatuses())));
  return rows.map((r) => ({ id: r.id, topicId: r.topicId, sectionRu: r.sectionRu, difficulty: r.difficulty }));
}

export async function todayPlanDay(userId: string, subjectId: string, now = Date.now()) {
  const [row] = await db
    .select()
    .from(planDays)
    .where(and(eq(planDays.userId, userId), eq(planDays.subjectId, subjectId), eq(planDays.day, almatyDateKey(now))))
    .limit(1);
  return row ? { attemptId: row.attemptId, completed: row.completedAt !== null } : null;
}

/**
 * Задание на сегодня. Один раз на день (по Алматы): повторный вызов возвращает то же задание.
 * Составляется по результатам: ошибки → слабые темы → свежие задания.
 */
export async function startDailyTask(userId: string, subjectId: string, now = Date.now()): Promise<{ attemptId: string; completed: boolean } | null> {
  const existing = await todayPlanDay(userId, subjectId, now);
  if (existing) return { attemptId: existing.attemptId, completed: existing.completed };

  const plan = await readPlan(userId, subjectId);
  if (!plan?.examDate) return null;

  const pool = await dailyPool(subjectId);
  const poolIds = new Set(pool.map((p) => p.id));
  const results = await lastResults(userId); // от новых к старым
  const mistakeIds = [...results].filter(([id, ok]) => !ok && poolIds.has(id)).map(([id]) => id);
  const answeredIds = new Set([...results.keys()].filter((id) => poolIds.has(id)));
  const progress = await subjectProgress(userId, subjectId);
  const topicAccuracy = Object.fromEntries(progress.topics.map((t) => [t.topicId, t.accuracy]));

  const { ids } = composeDailyTask({
    pool,
    topicAccuracy,
    mistakeIds,
    answeredIds,
    seed: `plan:${userId}:${subjectId}:${almatyDateKey(now)}`,
  });
  if (!ids.length) return null;

  const attemptId = await insertAttempt(userId, { mode: "plan", subjectId, questionIds: ids }, new Date(now));
  await db
    .insert(planDays)
    .values({ userId, subjectId, day: almatyDateKey(now), attemptId })
    .onConflictDoNothing();
  return { attemptId, completed: false };
}

/** Дни с закрытым заданием (по Алматы), от новых к старым — для серии. */
async function completedDays(userId: string, subjectId: string): Promise<string[]> {
  const rows = await db
    .select({ day: planDays.day })
    .from(planDays)
    .where(and(eq(planDays.userId, userId), eq(planDays.subjectId, subjectId), isNotNull(planDays.completedAt)))
    .orderBy(desc(planDays.day));
  return rows.map((r) => r.day);
}

export interface PlanState {
  subjectId: string;
  max: number;
  examDate: string | null;
  targetScore: number | null;
  /** Сколько дней до ЕНТ; null — дата не задана; 0 — сегодня */
  daysLeft: number | null;
  diagnostic: "pending" | "done" | "skipped" | "none";
  /** Последняя попытка диагностики (открытая или закрытая) — для ссылки на итог */
  diagnosticAttemptId: string | null;
  forecast: Forecast;
  today: { attemptId: string; completed: boolean } | null;
  streak: number;
  /** Все темы предмета в порядке разделов, с полосой освоения */
  sections: TopicForecast[];
  weak: TopicForecast[];
}

export async function planState(userId: string, subjectId: string, now = Date.now()): Promise<PlanState> {
  const max = examConfig(subjectId).max;
  const plan = await readPlan(userId, subjectId);
  const today = almatyDateKey(now);
  const progress = await subjectProgress(userId, subjectId);
  const order = (sectionRu: string) => {
    const i = (PROFILE_SECTION_ORDER as readonly string[]).indexOf(sectionRu);
    return i === -1 ? 100 : i;
  };
  const sections = [...progress.topics].sort(
    (a, b) => order(a.sectionRu) - order(b.sectionRu) || a.sectionRu.localeCompare(b.sectionRu) || a.nameRu.localeCompare(b.nameRu),
  );
  const diagnostic: PlanState["diagnostic"] =
    subjectId !== PROFILE_SUBJECT ? "none" : plan?.diagnosticDoneAt ? "done" : plan?.diagnosticSkippedAt ? "skipped" : "pending";
  const streak = streakDays(await completedDays(userId, subjectId), today);
  const [lastDiag] = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), eq(attempts.mode, "diagnostic")))
    .orderBy(desc(attempts.startedAt))
    .limit(1);
  return {
    subjectId,
    max,
    examDate: plan?.examDate ?? null,
    targetScore: plan?.targetScore ?? null,
    daysLeft: plan?.examDate ? dayDiff(today, plan.examDate) : null,
    diagnostic,
    diagnosticAttemptId: lastDiag?.id ?? null,
    forecast: await forecastAt(userId, subjectId, max),
    today: await todayPlanDay(userId, subjectId, now),
    streak,
    sections,
    weak: weakestTopics(sections, 3),
  };
}

/** Раздел спецификации по этой попытке */
export interface SectionResult {
  sectionRu: string;
  sectionKz: string;
  correct: number;
  total: number;
  accuracy: number | null;
  band: Band;
}

export interface DiagnosticResult {
  finished: boolean;
  /** Прогноз по 20 заданиям: средняя точность по разделам × 50. Грубый: по 2 заданиям на раздел. */
  score: number;
  max: number;
  /** 10 разделов профиля в порядке спецификации; по этой попытке */
  sections: SectionResult[];
  /** 3 самые слабые темы по этой попытке (темы, не разделы) */
  weak: TopicForecast[];
}

/** Итог диагностики: только попытка того же пользователя в режиме diagnostic. null — такой попытки нет. */
export async function diagnosticResult(userId: string, attemptId: string): Promise<DiagnosticResult | null> {
  const [a] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId), eq(attempts.mode, "diagnostic")))
    .limit(1);
  if (!a) return null;
  const max = examConfig(PROFILE_SUBJECT).max;
  if (!a.finishedAt) return { finished: false, score: 0, max, sections: [], weak: [] };

  const rows = await db
    .select({ ok: answers.isCorrect, topic: questions.topicId, section: topics.sectionRu })
    .from(answers)
    .innerJoin(questions, eq(answers.questionId, questions.id))
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(eq(answers.attemptId, attemptId));
  const topicRows = await db
    .select({ id: topics.id, nameRu: topics.nameRu, nameKz: topics.nameKz, sectionRu: topics.sectionRu, sectionKz: topics.sectionKz })
    .from(topics)
    .where(eq(topics.subjectId, PROFILE_SUBJECT));
  const stat = (mine: { ok: boolean | null }[]) => {
    const correct = mine.filter((r) => r.ok).length;
    const accuracy = mine.length ? correct / mine.length : null;
    return { correct, total: mine.length, accuracy, band: bandOf(accuracy) };
  };

  const sections: SectionResult[] = PROFILE_SECTION_ORDER.map((sectionRu) => {
    const sectionKz = topicRows.find((t) => t.sectionRu === sectionRu)?.sectionKz ?? sectionRu;
    return { sectionRu, sectionKz, ...stat(rows.filter((r) => r.section === sectionRu)) };
  });
  const topicLevel: TopicForecast[] = topicRows.map((tp) => {
    const s = stat(rows.filter((r) => r.topic === tp.id));
    return { topicId: tp.id, sectionRu: tp.sectionRu, nameRu: tp.nameRu, nameKz: tp.nameKz, accuracy: s.accuracy, answered: s.total, total: s.total, band: s.band };
  });
  return {
    finished: true,
    score: forecastScore(
      sections.map((s) => s.accuracy),
      max,
    ),
    max,
    sections,
    weak: weakestTopics(topicLevel, 3),
  };
}
