import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, lte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { visibleStatuses } from "@/lib/content-status";
import { pick, type Lang } from "@/lib/i18n";
import { mathToHtml } from "@/lib/math";
import { latexToPlain } from "@/lib/math-plain";
import { topicMastery, type TopicMastery } from "@/lib/mastery";
import { composeProfileExam, examConfig, type ComposeResult, type PoolItem } from "@/lib/ent-exam-spec";
import { getLesson } from "@/lib/reference-data";
import { scoreAnswer, scoreMatching } from "@/lib/scoring";
import { seededShuffle } from "@/lib/shuffle";
import { nextReviewState } from "@/lib/srs";
import { track } from "@/lib/analytics";
import { examAvailability, tasksLeftToday } from "@/lib/subscriptions";

const { subjects, topics, questions, options, attempts, answers, reviewItems, users, examDrafts, planDays, studyPlans } = schema;

/**
 * Попытка ссылается на users.id по внешнему ключу. Гость получает строку users только при первом
 * действии через startAttempt; другие пути (страница урока с самопроверкой) создают попытку сами —
 * без строки здесь падало с FOREIGN KEY, и весь экран урока отдавал 500.
 */
async function ensureUserRow(userId: string): Promise<void> {
  await db.insert(users).values({ id: userId, createdAt: new Date() }).onConflictDoNothing();
}

export const SESSION_SIZE = 10;
export const REVIEW_SIZE = 15;
/** Как на ЕНТ: 40 заданий по профильному предмету */
export const EXAM_SIZE = 40;
/** 240 минут на 120 заданий ЕНТ = 2 минуты на задание */
export const EXAM_SECONDS_PER_QUESTION = 120;
/** Запас на сеть: ответы, пришедшие чуть позже дедлайна, ещё принимаем */
const EXAM_GRACE_MS = 60_000;

/** diagnostic — входной тест; plan — задание на день; trap — тренировка по типу ошибки (см. plan-rules.ts) */
export type AttemptMode = "topic" | "mixed" | "review" | "exam" | "diagnostic" | "plan" | "trap";

// ---------- чтение прогресса ----------

/** Последний результат по каждому вопросу пользователя: questionId → correct */
export async function lastResults(userId: string): Promise<Map<string, boolean>> {
  const rows = await db
    .select({ questionId: answers.questionId, isCorrect: answers.isCorrect })
    .from(answers)
    .where(eq(answers.userId, userId))
    .orderBy(desc(answers.answeredAt));
  const map = new Map<string, boolean>();
  for (const r of rows) if (!map.has(r.questionId)) map.set(r.questionId, r.isCorrect);
  return map;
}

export interface TopicOverview {
  id: string;
  section: string;
  name: string;
  mastery: TopicMastery;
}

export async function getSubject(subjectId: string, lang: Lang) {
  const [s] = await db.select().from(subjects).where(eq(subjects.id, subjectId)).limit(1);
  if (!s) return null;
  return { id: s.id, name: lang === "kz" ? s.nameKz : s.nameRu };
}

export async function getSubjects(lang: Lang) {
  const rows = await db.select().from(subjects).orderBy(asc(subjects.sortOrder));
  return rows.map((s) => ({ id: s.id, name: lang === "kz" ? s.nameKz : s.nameRu }));
}

export async function getTopicsOverview(userId: string | null, subjectId: string, lang: Lang): Promise<TopicOverview[]> {
  const topicRows = await db.select().from(topics).where(eq(topics.subjectId, subjectId)).orderBy(asc(topics.sortOrder));
  const qRows = await db
    .select({ id: questions.id, topicId: questions.topicId })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(and(eq(topics.subjectId, subjectId), inArray(questions.status, visibleStatuses())));
  const results = userId ? await lastResults(userId) : new Map<string, boolean>();

  return topicRows.map((t) => {
    const qIds = qRows.filter((q) => q.topicId === t.id).map((q) => q.id);
    const last = qIds.filter((id) => results.has(id)).map((id) => results.get(id)!);
    return {
      id: t.id,
      section: lang === "kz" ? t.sectionKz : t.sectionRu,
      name: lang === "kz" ? t.nameKz : t.nameRu,
      mastery: topicMastery(qIds.length, last),
    };
  });
}

export async function getDueReviewCount(userId: string | null): Promise<number> {
  if (!userId) return 0;
  const rows = await db
    .select({ id: reviewItems.questionId })
    .from(reviewItems)
    .innerJoin(questions, eq(reviewItems.questionId, questions.id))
    .where(and(eq(reviewItems.userId, userId), lte(reviewItems.dueAt, new Date()), inArray(questions.status, visibleStatuses())));
  return rows.length;
}

// ---------- создание тренировки ----------

/**
 * Порядок отбора: сначала вопросы, где последний ответ был неверным, потом новые, потом уже решённые верно.
 * Внутри группы — перемешивание, чтобы тренировки не повторялись один в один.
 */
function prioritize(ids: string[], results: Map<string, boolean>, seed: string, limit: number): string[] {
  const wrong = ids.filter((id) => results.get(id) === false);
  const fresh = ids.filter((id) => !results.has(id));
  const right = ids.filter((id) => results.get(id) === true);
  return [...seededShuffle(wrong, seed + "w"), ...seededShuffle(fresh, seed + "f"), ...seededShuffle(right, seed + "r")].slice(0, limit);
}

/** Предмет, для которого пробник собирается по спецификации НЦТ */
export const PROFILE_SUBJECT = "math";

/** Банк предмета для пробника: видимые задания с типом, сложностью и группой контекста */
export async function examBank(subjectId: string): Promise<PoolItem[]> {
  const rows = await db
    .select({ id: questions.id, type: questions.type, difficulty: questions.difficulty, contextId: questions.contextId })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(and(eq(topics.subjectId, subjectId), inArray(questions.status, visibleStatuses())));
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    difficulty: (r.difficulty >= 1 && r.difficulty <= 3 ? r.difficulty : 2) as 1 | 2 | 3,
    contextId: r.contextId,
  }));
}

/** Что не хватает до состава по спецификации (для админки). Пустой shortfall = пробник собирается. */
export async function examCompositionReport(subjectId = PROFILE_SUBJECT): Promise<ComposeResult> {
  return composeProfileExam(await examBank(subjectId));
}

/** Задания одной группы контекста идут подряд; остальные — по одному. Порядок блоков перемешан по id попытки. */
export function blocksForExam(ids: string[], pool: PoolItem[], seed: string): string[] {
  const ctxOf = new Map(pool.map((p) => [p.id, p.contextId ?? null]));
  const blocks: string[][] = [];
  const open = new Map<string, string[]>();
  for (const qid of ids) {
    const c = ctxOf.get(qid);
    if (!c) {
      blocks.push([qid]);
      continue;
    }
    if (!open.has(c)) {
      const b: string[] = [];
      open.set(c, b);
      blocks.push(b);
    }
    open.get(c)!.push(qid);
  }
  return seededShuffle(blocks, seed).flat();
}

/**
 * Незаконченная тренировка того же вида. Её открываем, а не создаём новую: иначе возврат на страницу
 * или повторное «Решить» бросает уже решённые задания. Домашку и самопроверку урока не трогаем —
 * у них свои экраны (startHomework и getSelfCheckAttempt).
 */
export async function openAttemptId(
  userId: string,
  input: { mode: AttemptMode; subjectId?: string; topicId?: string },
  now = Date.now(),
): Promise<string | null> {
  const conds = [eq(attempts.userId, userId), eq(attempts.mode, input.mode), isNull(attempts.finishedAt), isNull(attempts.homeworkId)];
  if (input.mode === "exam") {
    conds.push(eq(attempts.subjectId, input.subjectId ?? PROFILE_SUBJECT), gt(attempts.deadlineAt, new Date(now)));
  } else if (input.mode === "topic") {
    if (!input.topicId) return null;
    conds.push(eq(attempts.topicId, input.topicId));
  } else if (input.mode === "mixed") {
    conds.push(input.subjectId ? eq(attempts.subjectId, input.subjectId) : isNull(attempts.subjectId));
  } else {
    conds.push(isNull(attempts.subjectId)); // review: без предмета
  }
  const rows = await db
    .select({ id: attempts.id, questionIds: attempts.questionIds })
    .from(attempts)
    .where(and(...conds))
    .orderBy(desc(attempts.startedAt))
    .limit(20);
  // Самопроверка урока — тоже mode topic; её состав совпадает с selfCheck урока, в тренировку темы её не открываем
  const selfCheck = input.mode === "topic" && input.topicId ? JSON.stringify(getLesson(input.topicId)?.selfCheck ?? []) : null;
  return rows.find((r) => r.questionIds !== selfCheck)?.id ?? null;
}

/** Записывает попытку с готовым составом. Общая точка для диагностики, задания на день и тренировки по ошибке. */
export async function insertAttempt(
  userId: string,
  input: { mode: AttemptMode; subjectId: string | null; questionIds: string[]; topicId?: string | null; trap?: string | null },
  now = new Date(),
): Promise<string> {
  const id = crypto.randomUUID();
  await ensureUserRow(userId);
  await db.insert(attempts).values({
    id,
    userId,
    subjectId: input.subjectId,
    topicId: input.topicId ?? null,
    mode: input.mode,
    trap: (input.trap ?? null) as (typeof attempts.$inferInsert)["trap"],
    questionIds: JSON.stringify(input.questionIds),
    startedAt: now,
    deadlineAt: null,
  });
  return id;
}

export async function createAttempt(
  userId: string,
  input: { mode: AttemptMode; subjectId?: string; topicId?: string; size?: number },
): Promise<string | null> {
  const size = input.size ?? SESSION_SIZE;
  // Пробник: с тарифом — без ограничений; без тарифа — 1 на предмет за 30 дней (examAvailability)
  if (input.mode === "exam" && !(await examAvailability(userId, input.subjectId ?? PROFILE_SUBJECT)).allowed) return null;
  const id = crypto.randomUUID();
  const statuses = visibleStatuses();
  let questionIds: string[] = [];
  let subjectId: string | null = input.subjectId ?? null;
  let topicId: string | null = null;

  if (input.mode === "review") {
    const due = await db
      .select({ id: reviewItems.questionId })
      .from(reviewItems)
      .innerJoin(questions, eq(reviewItems.questionId, questions.id))
      .where(and(eq(reviewItems.userId, userId), lte(reviewItems.dueAt, new Date()), inArray(questions.status, statuses)))
      .orderBy(asc(reviewItems.dueAt))
      .limit(REVIEW_SIZE);
    questionIds = seededShuffle(
      due.map((d) => d.id),
      id,
    );
    subjectId = null;
  } else if (input.mode === "topic" && input.topicId) {
    const [topic] = await db.select().from(topics).where(eq(topics.id, input.topicId)).limit(1);
    if (!topic) return null;
    topicId = topic.id;
    subjectId = topic.subjectId;
    const rows = await db
      .select({ id: questions.id })
      .from(questions)
      .where(and(eq(questions.topicId, topic.id), inArray(questions.status, statuses)));
    questionIds = prioritize(
      rows.map((r) => r.id),
      await lastResults(userId),
      id,
      size,
    );
  } else if (input.mode === "mixed") {
    // Без subjectId — смешанная тренировка по всем предметам
    const rows = await db
      .select({ id: questions.id })
      .from(questions)
      .innerJoin(topics, eq(questions.topicId, topics.id))
      .where(
        input.subjectId
          ? and(eq(topics.subjectId, input.subjectId), inArray(questions.status, statuses))
          : inArray(questions.status, statuses),
      );
    questionIds = prioritize(
      rows.map((r) => r.id),
      await lastResults(userId),
      id,
      size,
    );
  } else if (input.mode === "exam" && input.subjectId) {
    const pool = seededShuffle(await examBank(input.subjectId), id);
    // Состав по спецификации предмета; если задач не хватает, старый режим: случайные size заданий из банка
    const cfg = examConfig(input.subjectId);
    const composed = cfg.compose ? cfg.compose(pool) : null;
    if (composed?.ok) {
      questionIds = blocksForExam(composed.ids, pool, id);
    } else {
      questionIds = pool.map((p) => p.id).slice(0, cfg.size);
    }
  } else {
    return null;
  }

  if (!questionIds.length) return null;

  const now = new Date();
  await ensureUserRow(userId);
  await db.insert(attempts).values({
    id,
    userId,
    subjectId,
    topicId,
    mode: input.mode,
    questionIds: JSON.stringify(questionIds),
    startedAt: now,
    deadlineAt: input.mode === "exam" ? new Date(now.getTime() + questionIds.length * EXAM_SECONDS_PER_QUESTION * 1000) : null,
  });
  if (input.mode === "exam") await track(userId, "exam_started", { subject: subjectId ?? "" });
  return id;
}

// ---------- показ тренировки ----------

export interface OptionView {
  id: string;
  /** Простой текст без разметки: для <option> и подписей */
  text: string;
  /** Готовая HTML-разметка (формулы отрендерены на сервере) */
  textHtml: string;
}

export interface FeedbackView {
  points: number;
  maxPoints: number;
  isCorrect: boolean;
  selectedIds: string[];
  correctIds: string[];
  /** Только matching: что выбрал ученик и какие пары верные (left id → right id) */
  selectedPairs: Record<string, string>;
  correctPairs: Record<string, string>;
  explanationHtml: string;
  explanationFallback: boolean;
  /** Пошаговый разбор (если есть): HTML шага и отметка типичной ошибки */
  steps: { html: string; mistake: boolean }[];
  source: {
    title: string;
    url: string | null;
    legalRef: string | null;
    verifiedAt: string | null;
    reviewNote: string | null;
    status: string;
  };
}

export interface QuestionView {
  id: string;
  type: "single" | "multiple" | "matching";
  topicId: string;
  topicName: string;
  /** Условие группы «по контексту» (таблица, текст); null для обычных заданий */
  /** HTML: условие группы «по контексту» */
  stimulusHtml: string | null;
  contextId: string | null;
  /** SVG-рисунок к условию на нужном языке (разметка из контента) */
  figureSvg: string | null;
  /** HTML: текст задания */
  promptHtml: string;
  promptFallback: boolean;
  options: OptionView[];
  /** Только matching: левая колонка (строки) и перемешанная правая (варианты). Без верных пар. */
  left: OptionView[];
  right: OptionView[];
  /** Есть только у уже отвеченных вопросов: правильные ответы не уходят в браузер заранее */
  feedback: FeedbackView | null;
}

export interface AttemptView {
  id: string;
  mode: AttemptMode;
  subjectId: string | null;
  topicId: string | null;
  finished: boolean;
  startedAt: number;
  finishedAt: number | null;
  /** Только у пробника */
  deadlineAt: number | null;
  /** Только у незаконченного пробника: выбор ученика по заданиям (без проверки) */
  drafts: Record<string, string[] | Record<string, string>>;
  questions: QuestionView[];
}

async function loadAttempt(attemptId: string, userId: string) {
  const [a] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
    .limit(1);
  return a ?? null;
}

/** Баллы за задание: single 1; multiple и matching 2 (схема 2/1/0, см. scoring.ts). */
export function maxPointsFor(type: "single" | "multiple" | "matching"): number {
  return type === "single" ? 1 : 2;
}

/** Верные пары matching: левая строка → её matchOf (id правого варианта). */
export function correctPairsOf(opts: (typeof options.$inferSelect)[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const o of opts) if (o.pairRole === "left" && o.matchOf) out[o.id] = o.matchOf;
  return out;
}

/** selected хранится как JSON: массив id (single/multiple) или объект пар (matching). */
function parseSelected(type: "single" | "multiple" | "matching", raw: string): { ids: string[]; pairs: Record<string, string> } {
  const v = JSON.parse(raw) as unknown;
  if (type === "matching") return { ids: [], pairs: v && !Array.isArray(v) ? (v as Record<string, string>) : {} };
  return { ids: Array.isArray(v) ? (v as string[]) : [], pairs: {} };
}

/** Разбор из JSON банка → HTML шагов (формулы уже отрендерены). */
export function parseSteps(json: string | null, lang: Lang): { html: string; mistake: boolean }[] {
  if (!json) return [];
  const steps = JSON.parse(json) as { ru: string; kz?: string; mistake?: boolean }[];
  return steps.map((s) => ({ html: mathToHtml(pick(lang, s.ru, s.kz).text), mistake: s.mistake === true }));
}

export function parseFigure(json: string | null, lang: Lang): string | null {
  if (!json) return null;
  const f = JSON.parse(json) as { ru: string; kz: string };
  return lang === "kz" ? f.kz || f.ru : f.ru;
}

function buildFeedback(
  q: typeof questions.$inferSelect,
  opts: (typeof options.$inferSelect)[],
  ans: { points: number; maxPoints: number; isCorrect: boolean; selected: string },
  lang: Lang,
): FeedbackView {
  const expl = pick(lang, q.explanationRu, q.explanationKz);
  const sel = parseSelected(q.type, ans.selected);
  return {
    points: ans.points,
    maxPoints: ans.maxPoints,
    isCorrect: ans.isCorrect,
    selectedIds: sel.ids,
    selectedPairs: sel.pairs,
    correctPairs: q.type === "matching" ? correctPairsOf(opts) : {},
    correctIds: q.type === "matching" ? [] : opts.filter((o) => o.isCorrect).map((o) => o.id),
    explanationHtml: mathToHtml(expl.text),
    steps: parseSteps(q.stepsJson, lang),
    explanationFallback: expl.fallback,
    source: {
      title: q.sourceTitle,
      url: q.sourceUrl,
      legalRef: q.legalRef,
      verifiedAt: q.verifiedAt,
      reviewNote: q.reviewNote,
      status: q.status,
    },
  };
}

/**
 * «Проверь себя» в уроке: попытка из 3 задач темы (id из content/lessons.json).
 * Одна и та же попытка, пока состав задач не меняется; ответы проверяются на сервере, как в практике.
 */
export async function getSelfCheckAttempt(userId: string, topicId: string, questionIds: string[]): Promise<string | null> {
  if (!questionIds.length) return null;
  const rows = await db
    .select({ id: questions.id, topicId: questions.topicId, status: questions.status })
    .from(questions)
    .where(inArray(questions.id, questionIds));
  const statuses = visibleStatuses();
  const ok = questionIds.every((id) => rows.some((r) => r.id === id && r.topicId === topicId && statuses.includes(r.status)));
  if (!ok) return null;

  const [topic] = await db.select().from(topics).where(eq(topics.id, topicId)).limit(1);
  if (!topic) return null;
  const mine = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.userId, userId), eq(attempts.mode, "topic"), eq(attempts.topicId, topicId)))
    .orderBy(desc(attempts.startedAt));
  const same = mine.find((a) => a.questionIds === JSON.stringify(questionIds));
  if (same) return same.id;

  const id = crypto.randomUUID();
  await ensureUserRow(userId);
  await db.insert(attempts).values({
    id,
    userId,
    subjectId: topic.subjectId,
    topicId,
    mode: "topic",
    questionIds: JSON.stringify(questionIds),
    startedAt: new Date(),
    deadlineAt: null,
  });
  return id;
}

export async function getAttemptView(attemptId: string, userId: string, lang: Lang): Promise<AttemptView | null> {
  const a = await loadAttempt(attemptId, userId);
  if (!a) return null;
  const ids = JSON.parse(a.questionIds) as string[];

  const [qRows, oRows, aRows, tRows] = await Promise.all([
    db.select().from(questions).where(inArray(questions.id, ids)),
    db.select().from(options).where(inArray(options.questionId, ids)).orderBy(asc(options.sortOrder)),
    db.select().from(answers).where(eq(answers.attemptId, a.id)),
    db.select().from(topics),
  ]);

  const views: QuestionView[] = [];
  for (const qid of ids) {
    const q = qRows.find((r) => r.id === qid);
    if (!q) continue; // вопрос удалили из базы — пропускаем
    const opts = oRows.filter((o) => o.questionId === qid);
    const ans = aRows.find((r) => r.questionId === qid);
    const topic = tRows.find((tp) => tp.id === q.topicId);
    const prompt = pick(lang, q.promptRu, q.promptKz);
    const figureSvg = parseFigure(q.figureJson, lang);
    const stimulus = q.stimulusRu ? mathToHtml(pick(lang, q.stimulusRu, q.stimulusKz).text) : null;
    // Правые варианты matching перемешиваем; верные пары в представление не попадают
    const isMatching = q.type === "matching";
    const toView = (o: (typeof opts)[number]): OptionView => ({ id: o.id, text: latexToPlain(pick(lang, o.textRu, o.textKz).text), textHtml: mathToHtml(pick(lang, o.textRu, o.textKz).text) });
    views.push({
      id: q.id,
      type: q.type,
      topicId: q.topicId,
      topicName: topic ? (lang === "kz" ? topic.nameKz : topic.nameRu) : "",
      stimulusHtml: stimulus,
      figureSvg,
      contextId: q.contextId,
      promptHtml: mathToHtml(prompt.text),
      promptFallback: prompt.fallback,
      options: isMatching ? [] : seededShuffle(opts, a.id + qid).map(toView),
      left: isMatching ? opts.filter((o) => o.pairRole === "left").map(toView) : [],
      right: isMatching ? seededShuffle(opts.filter((o) => o.pairRole === "right"), a.id + qid).map(toView) : [],
      // После завершения (пробник) показываем верный ответ и для неотвеченных вопросов
      feedback: ans
        ? buildFeedback(q, opts, ans, lang)
        : a.finishedAt
          ? buildFeedback(q, opts, { points: 0, maxPoints: maxPointsFor(q.type), isCorrect: false, selected: "[]" }, lang)
          : null,
    });
  }

  // Черновики пробника восстанавливаем, пока пробник не сдан: они нигде не проверяются
  const draftRows = isBatchMode(a.mode) && !a.finishedAt ? await db.select().from(examDrafts).where(eq(examDrafts.attemptId, a.id)) : [];
  const drafts = Object.fromEntries(draftRows.map((d) => [d.questionId, JSON.parse(d.selected) as string[] | Record<string, string>]));

  return {
    id: a.id,
    mode: a.mode,
    subjectId: a.subjectId,
    topicId: a.topicId,
    finished: !!a.finishedAt,
    startedAt: a.startedAt.getTime(),
    finishedAt: a.finishedAt?.getTime() ?? null,
    deadlineAt: a.deadlineAt?.getTime() ?? null,
    drafts,
    questions: views,
  };
}

// ---------- ответ ----------

/**
 * Пробник и входной тест сдаются пачкой: ответы не проверяются по одному, верность видна только после сдачи.
 * Иначе пробник превращается в тренировку, а входной тест подсказывает ответы.
 */
export function isBatchMode(mode: AttemptMode): boolean {
  return mode === "exam" || mode === "diagnostic";
}

type AnswerError = "not_found" | "not_in_attempt" | "already_answered" | "bad_options" | "exam_mode" | "not_exam" | "finished" | "daily_limit";

export type SubmitResult = { ok: true; feedback: FeedbackView; finished: boolean } | { ok: false; error: AnswerError };

/** Проверка, запись ответа и обновление очереди повторения. Общая для тренировки и пробника. */
/** Ответ ученика: id вариантов (single/multiple) или пары left→right (matching). */
export type Answer = { optionIds: string[] } | { pairs: Record<string, string> };

/** Проверяет пары: каждая левая строка и каждая правая — из этого вопроса, правые не повторяются. */
export function validatePairs(
  pairs: Record<string, string>,
  opts: (typeof options.$inferSelect)[],
): { ok: true; pairs: Record<string, string> } | { ok: false } {
  const lefts = new Set(opts.filter((o) => o.pairRole === "left").map((o) => o.id));
  const rights = new Set(opts.filter((o) => o.pairRole === "right").map((o) => o.id));
  const entries = Object.entries(pairs);
  if (!entries.length) return { ok: false };
  for (const [l, r] of entries) if (!lefts.has(l) || !rights.has(r)) return { ok: false };
  if (new Set(entries.map(([, r]) => r)).size !== entries.length) return { ok: false };
  return { ok: true, pairs };
}

async function recordAnswer(
  a: typeof attempts.$inferSelect,
  userId: string,
  questionId: string,
  answer: Answer,
  now: Date,
): Promise<
  | {
      ok: true;
      q: typeof questions.$inferSelect;
      opts: (typeof options.$inferSelect)[];
      row: typeof answers.$inferInsert & { selected: string; points: number; maxPoints: number; isCorrect: boolean };
    }
  | { ok: false; error: AnswerError }
> {
  const ids = JSON.parse(a.questionIds) as string[];
  if (!ids.includes(questionId)) return { ok: false, error: "not_in_attempt" };

  const [q] = await db.select().from(questions).where(eq(questions.id, questionId)).limit(1);
  if (!q) return { ok: false, error: "not_in_attempt" };
  const opts = await db.select().from(options).where(eq(options.questionId, questionId));

  let selected: string;
  let score: { points: number; maxPoints: number; isCorrect: boolean };
  if (q.type === "matching") {
    if (!("pairs" in answer)) return { ok: false, error: "bad_options" };
    const v = validatePairs(answer.pairs, opts);
    if (!v.ok) return { ok: false, error: "bad_options" };
    score = scoreMatching(correctPairsOf(opts), v.pairs);
    selected = JSON.stringify(v.pairs);
  } else {
    if (!("optionIds" in answer)) return { ok: false, error: "bad_options" };
    const unique = [...new Set(answer.optionIds)];
    const validIds = new Set(opts.filter((o) => o.pairRole == null).map((o) => o.id));
    if (!unique.length || unique.some((id) => !validIds.has(id))) return { ok: false, error: "bad_options" };
    if (q.type === "single" && unique.length !== 1) return { ok: false, error: "bad_options" };
    score = scoreAnswer(
      q.type,
      opts.filter((o) => o.isCorrect).map((o) => o.id),
      unique,
    );
    selected = JSON.stringify(unique);
  }
  const row = {
    id: crypto.randomUUID(),
    attemptId: a.id,
    userId,
    questionId,
    selected,
    isCorrect: score.isCorrect,
    points: score.points,
    maxPoints: score.maxPoints,
    answeredAt: now,
  };

  // Уникальный индекс (attempt, question) не даёт ответить дважды, даже при гонке запросов
  const inserted = await db.insert(answers).values(row).onConflictDoNothing().returning({ id: answers.id });
  if (!inserted.length) return { ok: false, error: "already_answered" };

  const [prev] = await db
    .select()
    .from(reviewItems)
    .where(and(eq(reviewItems.userId, userId), eq(reviewItems.questionId, questionId)))
    .limit(1);
  const next = nextReviewState(prev ? { box: prev.box, dueAt: prev.dueAt.getTime() } : null, score.isCorrect, now.getTime());
  if (next) {
    const values = { userId, questionId, box: next.box, dueAt: new Date(next.dueAt), updatedAt: now };
    await db
      .insert(reviewItems)
      .values(values)
      .onConflictDoUpdate({
        target: [reviewItems.userId, reviewItems.questionId],
        set: { box: values.box, dueAt: values.dueAt, updatedAt: now },
      });
  }
  return { ok: true, q, opts, row };
}

export async function submitAnswer(
  attemptId: string,
  userId: string,
  questionId: string,
  answer: Answer,
  lang: Lang,
): Promise<SubmitResult> {
  const a = await loadAttempt(attemptId, userId);
  if (!a) return { ok: false, error: "not_found" };
  // В пробнике ответы не проверяются по одному — иначе это не пробник
  if (isBatchMode(a.mode)) return { ok: false, error: "exam_mode" };

  const now = new Date();
  // Бесплатный уровень: лимит задач в день (по Алматы). Проверка здесь, а не в UI.
  // Входной тест не считаем в лимит: он один раз, и без него плана не будет.
  const left = a.mode === "diagnostic" ? null : await tasksLeftToday(userId, now.getTime());
  if (left !== null && left <= 0) return { ok: false, error: "daily_limit" };

  const r = await recordAnswer(a, userId, questionId, answer, now);
  if (!r.ok) return r;

  // Закрываем тренировку, когда отвечены все вопросы
  const total = (JSON.parse(a.questionIds) as string[]).length;
  const answeredCount = (await db.select({ id: answers.id }).from(answers).where(eq(answers.attemptId, a.id))).length;
  const finished = answeredCount >= total;
  if (finished && !a.finishedAt) {
    await db.update(attempts).set({ finishedAt: now }).where(eq(attempts.id, a.id));
    await onPlanAttemptFinished(a.mode, a.id, userId, a.subjectId, now);
  }

  await track(userId, "task_answered", { source: a.mode, correct: r.row.isCorrect });
  return { ok: true, feedback: buildFeedback(r.q, r.opts, r.row, lang), finished };
}

/**
 * Закрытие попытки плана: задание дня и диагностика. Отметка выполнения — это закрытая попытка.
 * Пишем прямо здесь, а не через study-plan.ts: тот модуль сам импортирует практику.
 */
async function onPlanAttemptFinished(mode: AttemptMode, attemptId: string, userId: string, subjectId: string | null, now: Date): Promise<void> {
  if (mode === "plan") {
    await db.update(planDays).set({ completedAt: now }).where(eq(planDays.attemptId, attemptId));
    await track(userId, "plan_day_done", { subject: subjectId ?? "" });
  } else if (mode === "diagnostic") {
    await db
      .update(studyPlans)
      .set({ diagnosticDoneAt: now, updatedAt: now })
      .where(and(eq(studyPlans.userId, userId), eq(studyPlans.subjectId, subjectId ?? PROFILE_SUBJECT)));
    await track(userId, "diagnostic_done", { subject: subjectId ?? "" });
  }
}

/**
 * Сдача пробника целиком. Ответы после дедлайна (с запасом на сеть) не засчитываются —
 * пробник всё равно закрывается, неотвеченные вопросы = 0 баллов.
 */
/**
 * Черновик пробника: сохраняет выбор ученика по одному заданию. Ответ не проверяется:
 * в результате нет ни верно/неверно, ни баллов. null — ученик снял все отметки.
 */
export async function saveExamDraft(
  attemptId: string,
  userId: string,
  questionId: string,
  selected: Answer | null,
): Promise<{ ok: true } | { ok: false; error: AnswerError }> {
  const a = await loadAttempt(attemptId, userId);
  if (!a) return { ok: false, error: "not_found" };
  if (!isBatchMode(a.mode)) return { ok: false, error: "not_exam" };
  if (a.finishedAt) return { ok: false, error: "finished" };
  const now = new Date();
  if (a.deadlineAt && now.getTime() > a.deadlineAt.getTime() + EXAM_GRACE_MS) return { ok: false, error: "finished" };
  if (!(JSON.parse(a.questionIds) as string[]).includes(questionId)) return { ok: false, error: "not_in_attempt" };

  const where = and(eq(examDrafts.attemptId, a.id), eq(examDrafts.questionId, questionId));
  if (!selected || ("optionIds" in selected && !selected.optionIds.length) || ("pairs" in selected && !Object.keys(selected.pairs).length)) {
    await db.delete(examDrafts).where(where);
    return { ok: true };
  }

  // Проверяем только, что выбраны варианты этого задания и формат подходит; верность не смотрим
  const [q] = await db.select({ type: questions.type }).from(questions).where(eq(questions.id, questionId)).limit(1);
  if (!q) return { ok: false, error: "not_in_attempt" };
  const opts = await db.select().from(options).where(eq(options.questionId, questionId));
  if ("pairs" in selected) {
    if (q.type !== "matching" || !validatePairs(selected.pairs, opts).ok) return { ok: false, error: "bad_options" };
  } else {
    const valid = new Set(opts.filter((o) => !o.pairRole).map((o) => o.id));
    const ids = selected.optionIds;
    const unique = new Set(ids).size === ids.length;
    if (q.type === "matching" || !unique || !ids.every((id) => valid.has(id)) || (q.type === "single" && ids.length > 1)) {
      return { ok: false, error: "bad_options" };
    }
  }

  const payload = JSON.stringify("pairs" in selected ? selected.pairs : selected.optionIds);
  await db
    .insert(examDrafts)
    .values({ attemptId: a.id, questionId, selected: payload, updatedAt: now })
    .onConflictDoUpdate({ target: [examDrafts.attemptId, examDrafts.questionId], set: { selected: payload, updatedAt: now } });
  return { ok: true };
}

export async function finishExam(
  attemptId: string,
  userId: string,
  submitted: { questionId: string; answer: Answer }[],
): Promise<{ ok: true; late: boolean } | { ok: false; error: AnswerError }> {
  const a = await loadAttempt(attemptId, userId);
  if (!a) return { ok: false, error: "not_found" };
  if (!isBatchMode(a.mode)) return { ok: false, error: "not_exam" };
  if (a.finishedAt) return { ok: false, error: "finished" };
  // Начатый пробник сдаётся, даже если тариф закончился в процессе: доступ проверен при старте (createAttempt).

  const now = new Date();
  const late = !!a.deadlineAt && now.getTime() > a.deadlineAt.getTime() + EXAM_GRACE_MS;

  if (!late) {
    const seen = new Set<string>();
    for (const s of submitted) {
      const empty = "optionIds" in s.answer ? !s.answer.optionIds.length : !Object.keys(s.answer.pairs).length;
      if (seen.has(s.questionId) || empty) continue;
      seen.add(s.questionId);
      // Плохой вариант в одном вопросе не должен ломать сдачу всего пробника
      await recordAnswer(a, userId, s.questionId, s.answer, now);
    }
  }

  await db
    .update(attempts)
    .set({ finishedAt: now })
    .where(and(eq(attempts.id, a.id), isNull(attempts.finishedAt)));
  // Черновики больше не нужны: итог уже в answers
  await db.delete(examDrafts).where(eq(examDrafts.attemptId, a.id));
  if (a.mode === "exam") await track(userId, "exam_finished");
  else await onPlanAttemptFinished(a.mode, a.id, userId, a.subjectId, now);
  return { ok: true, late };
}

// ---------- результат ----------

export async function getAttemptResult(attemptId: string, userId: string, lang: Lang) {
  const view = await getAttemptView(attemptId, userId, lang);
  if (!view) return null;
  const answered = view.questions.filter((q) => q.feedback && (q.feedback.selectedIds.length > 0 || Object.keys(q.feedback.selectedPairs).length > 0));
  const points = answered.reduce((s, q) => s + q.feedback!.points, 0);
  const maxPoints = view.questions.reduce((s, q) => s + maxPointsFor(q.type), 0);

  const byTopic = new Map<string, { name: string; correct: number; total: number }>();
  for (const q of view.questions) {
    const entry = byTopic.get(q.topicName) ?? { name: q.topicName, correct: 0, total: 0 };
    entry.total++;
    if (q.feedback?.isCorrect) entry.correct++;
    byTopic.set(q.topicName, entry);
  }

  return {
    view,
    points,
    maxPoints,
    correctCount: answered.filter((q) => q.feedback!.isCorrect).length,
    total: view.questions.length,
    byTopic: [...byTopic.values()],
    mistakes: view.questions.filter((q) => q.feedback && !q.feedback.isCorrect),
    unanswered: view.questions.filter((q) => !q.feedback || q.feedback.selectedIds.length === 0).length,
    durationMs: view.finishedAt ? view.finishedAt - view.startedAt : null,
  };
}

/** Сколько вопросов доступно для пробника по каждому предмету */
export async function examPool(): Promise<Map<string, number>> {
  const rows = await db
    .select({ subjectId: topics.subjectId, id: questions.id })
    .from(questions)
    .innerJoin(topics, eq(questions.topicId, topics.id))
    .where(inArray(questions.status, visibleStatuses()));
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.subjectId, (map.get(r.subjectId) ?? 0) + 1);
  return map;
}
