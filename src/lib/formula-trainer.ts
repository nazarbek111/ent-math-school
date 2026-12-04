import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import { track } from "@/lib/analytics";
import { db, schema } from "@/lib/db";
import { pick, type Lang } from "@/lib/i18n";
import { almatyDayStart, formulaCardLimit } from "@/lib/plans";
import { canReviewCard, buildFormulaQueue, cardsLeftToday, nextFormulaState, pickQuizTerms, quizOptions, QUIZ_SIZE, type QuizTerm } from "@/lib/formula-rules";
import { formulas } from "@/lib/reference-data";
import { getTier } from "@/lib/subscriptions";

const { formulaReviewItems, formulaQuizzes } = schema;

/** Кто отвечает: id (гость или аккаунт) и зарегистрирован ли. События пишем только для аккаунтов. */
export interface Who {
  id: string;
  registered: boolean;
}

const TERMS = formulas.terms;

function termById(id: string) {
  return TERMS.find((t) => t.id === id) ?? null;
}

export interface TrainerCard {
  termId: string;
  branch: string;
  /** Лицевая сторона: ситуация, когда нужна формула */
  situation: string;
  /** Оборот: название, формула и пример */
  term: string;
  def: string;
  example: string;
}

function cardOf(termId: string, lang: Lang): TrainerCard | null {
  const t = termById(termId);
  if (!t) return null;
  return {
    termId: t.id,
    branch: t.branch,
    situation: pick(lang, t.situationRu, t.situationKz).text,
    term: pick(lang, t.termRu, t.termKz).text,
    def: pick(lang, t.defRu, t.defKz).text,
    example: pick(lang, t.exampleRu, t.exampleKz).text,
  };
}

/** Карточек, которые уже открывали сегодня (по Алматы). Считаем карточки, а не ответы. */
async function reviewedTodayCount(userId: string, now: number): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)` })
    .from(formulaReviewItems)
    .where(and(eq(formulaReviewItems.userId, userId), gte(formulaReviewItems.updatedAt, new Date(almatyDayStart(now)))));
  return Number(r?.n ?? 0);
}

/**
 * Сессия тренажёра на сегодня: просроченные карточки, потом новые; для бесплатного уровня — не больше остатка лимита.
 * queueLength — сколько карточек будет в сессии («Повторить N формул сегодня»).
 */
export async function trainerSession(who: Who, lang: Lang, now = Date.now()) {
  const limit = formulaCardLimit(await getTier(who.id, now));
  const reviewedToday = await reviewedTodayCount(who.id, now);
  const items = await db.select().from(formulaReviewItems).where(eq(formulaReviewItems.userId, who.id));
  const due = items
    .filter((i) => i.dueAt.getTime() <= now)
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .map((i) => i.termId);
  const known = new Set(items.map((i) => i.termId));
  const fresh = TERMS.map((t) => t.id).filter((id) => !known.has(id));
  const left = cardsLeftToday(limit, reviewedToday);
  const queue = buildFormulaQueue(due, fresh, left);
  return {
    limit,
    left,
    reviewedToday,
    queueLength: queue.length,
    cards: queue.map((id) => cardOf(id, lang)).filter((c): c is TrainerCard => c !== null),
  };
}

export type ReviewResult = { ok: true } | { ok: false; error: "unknown_term" | "daily_limit" };

/** Ответ «знаю» / «не знаю» на карточку. Лимит бесплатного уровня проверяем здесь, а не в интерфейсе. */
export async function recordFormulaReview(who: Who, termId: string, known: boolean, now = Date.now()): Promise<ReviewResult> {
  if (!termById(termId)) return { ok: false, error: "unknown_term" };
  const [prev] = await db
    .select()
    .from(formulaReviewItems)
    .where(and(eq(formulaReviewItems.userId, who.id), eq(formulaReviewItems.termId, termId)))
    .limit(1);

  const limit = formulaCardLimit(await getTier(who.id, now));
  if (limit !== null) {
    const touchedToday = !!prev && prev.updatedAt.getTime() >= almatyDayStart(now);
    if (!canReviewCard(limit, await reviewedTodayCount(who.id, now), touchedToday)) return { ok: false, error: "daily_limit" };
  }

  const next = nextFormulaState(prev ? { box: prev.box, dueAt: prev.dueAt.getTime() } : null, known, now);
  await db
    .insert(formulaReviewItems)
    .values({ userId: who.id, termId, box: next.box, dueAt: new Date(next.dueAt), updatedAt: new Date(now) })
    .onConflictDoUpdate({
      target: [formulaReviewItems.userId, formulaReviewItems.termId],
      set: { box: next.box, dueAt: new Date(next.dueAt), updatedAt: new Date(now) },
    });
  if (who.registered) await track(who.id, "formula_reviewed", { known }, now);
  return { ok: true };
}

// ---------- мини-тест ----------

interface QuizItem {
  termId: string;
  options: string[];
  chosen: string | null;
}

function quizTerms(): QuizTerm[] {
  return TERMS.map((t) => ({ id: t.id, branch: t.branch, def: t.defRu, confuse: t.confuse }));
}

/** Новый мини-тест: QUIZ_SIZE формул и по QUIZ_OPTIONS вариантов к каждой. Правильный термин хранится только в items. */
export async function startQuiz(who: Who, now = Date.now()): Promise<string> {
  const id = crypto.randomUUID();
  const all = quizTerms();
  const items: QuizItem[] = pickQuizTerms(
    all.map((t) => t.id),
    id,
    QUIZ_SIZE,
  ).map((termId, i) => {
    const term = all.find((t) => t.id === termId)!;
    return { termId, options: quizOptions(term, all, `${id}:${i}`), chosen: null };
  });
  await db.insert(formulaQuizzes).values({ id, userId: who.id, items: JSON.stringify(items), createdAt: new Date(now) });
  if (who.registered) await track(who.id, "quiz_started", { kind: "formula" }, now);
  return id;
}

export interface QuizView {
  id: string;
  answered: number;
  correct: number;
  total: number;
  questions: {
    index: number;
    prompt: string;
    /** Варианты — номера, а не id терминов: id до ответа по ним не угадать */
    options: { index: number; text: string }[];
    feedback: { chosen: number; correct: boolean; correctText: string; example: string } | null;
  }[];
}

export async function quizView(quizId: string, who: Who, lang: Lang): Promise<QuizView | null> {
  const [row] = await db
    .select()
    .from(formulaQuizzes)
    .where(and(eq(formulaQuizzes.id, quizId), eq(formulaQuizzes.userId, who.id)))
    .limit(1);
  if (!row) return null;
  const items = JSON.parse(row.items) as QuizItem[];
  const questions = items.map((it, index) => {
    const right = termById(it.termId)!;
    const chosenIndex = it.chosen === null ? -1 : it.options.indexOf(it.chosen);
    return {
      index,
      prompt: pick(lang, right.termRu, right.termKz).text,
      options: it.options.map((id, i) => ({ index: i, text: pick(lang, termById(id)!.defRu, termById(id)!.defKz).text })),
      feedback:
        it.chosen === null
          ? null
          : {
              chosen: chosenIndex,
              correct: it.chosen === it.termId,
              correctText: pick(lang, right.defRu, right.defKz).text,
              example: pick(lang, right.exampleRu, right.exampleKz).text,
            },
    };
  });
  return {
    id: row.id,
    answered: items.filter((i) => i.chosen !== null).length,
    correct: items.filter((i) => i.chosen !== null && i.chosen === i.termId).length,
    total: items.length,
    questions,
  };
}

export type QuizAnswerResult = { ok: true; correct: boolean; correctText: string; example: string } | { ok: false; error: "not_found" | "bad_option" | "already_answered" };

/**
 * Ответ на вопрос мини-теста. Проверка — на сервере: правильный термин сравнивается с выбранным.
 * Запись защищена от гонки: JSON меняем, только если он не менялся с момента чтения.
 */
export async function answerQuiz(quizId: string, who: Who, questionIndex: number, optionIndex: number, lang: Lang, now = Date.now()): Promise<QuizAnswerResult> {
  const [row] = await db
    .select()
    .from(formulaQuizzes)
    .where(and(eq(formulaQuizzes.id, quizId), eq(formulaQuizzes.userId, who.id)))
    .limit(1);
  if (!row) return { ok: false, error: "not_found" };
  const items = JSON.parse(row.items) as QuizItem[];
  const item = items[questionIndex];
  if (!item) return { ok: false, error: "bad_option" };
  if (item.chosen !== null) return { ok: false, error: "already_answered" };
  const chosen = item.options[optionIndex];
  if (chosen === undefined) return { ok: false, error: "bad_option" };

  items[questionIndex] = { ...item, chosen };
  const saved = await db
    .update(formulaQuizzes)
    .set({ items: JSON.stringify(items) })
    .where(and(eq(formulaQuizzes.id, quizId), eq(formulaQuizzes.items, row.items)))
    .returning({ id: formulaQuizzes.id });
  if (!saved.length) return { ok: false, error: "already_answered" };

  const correct = chosen === item.termId;
  if (who.registered) await track(who.id, "quiz_answered", { kind: "formula", correct }, now);
  const right = termById(item.termId)!;
  return { ok: true, correct, correctText: pick(lang, right.defRu, right.defKz).text, example: pick(lang, right.exampleRu, right.exampleKz).text };
}
