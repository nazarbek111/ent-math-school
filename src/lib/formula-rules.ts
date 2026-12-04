/**
 * Правила тренажёра формул и мини-теста — чистые функции без базы (покрыты tests/teacher-requests.test.ts).
 * Интервалы — те же, что у повтора ошибок (srs.ts): 1 → 3 → 7 → 16 → 35 дней.
 */
import { nextReviewState } from "@/lib/srs";
import { seededShuffle } from "@/lib/shuffle";

/** Карточка ещё не в очереди: box 0 до первого ответа. */
export const NEW_CARD_BOX = 0;

export interface CardState {
  box: number;
  dueAt: number;
}

/**
 * Ответ на карточку. «Знаю» — на следующую коробку, «не знаю» — в первую (вернётся завтра).
 * Новая карточка стартует с box 0, поэтому и «знаю», и «не знаю» в первый раз дают box 1 — через сутки.
 */
export function nextFormulaState(prev: CardState | null, known: boolean, now: number): CardState {
  const base = prev ?? { box: NEW_CARD_BOX, dueAt: now };
  return nextReviewState(base, known, now) ?? base;
}

/** Очередь сессии: сначала просроченные (уже переданы по порядку срока), потом новые — в порядке справочника. */
export function buildFormulaQueue(due: string[], fresh: string[], limit: number | null): string[] {
  const all = [...due, ...fresh];
  return limit === null ? all : all.slice(0, Math.max(0, limit));
}

/** Сколько карточек ещё можно открыть сегодня. null — без лимита. */
export function cardsLeftToday(limit: number | null, reviewedToday: number): number | null {
  return limit === null ? null : Math.max(0, limit - reviewedToday);
}

/**
 * Можно ли ответить на карточку. Карточка, которую уже открывали сегодня, второй раз лимит не тратит:
 * лимит считает карточки, а не ответы.
 */
export function canReviewCard(limit: number | null, reviewedToday: number, touchedToday: boolean): boolean {
  if (limit === null || touchedToday) return true;
  return reviewedToday < limit;
}

// ---------- мини-тест «выбери верную формулу» ----------

export interface QuizTerm {
  id: string;
  branch: string;
  /** Текст формулы на языке ответа; для проверки дубликатов берём русский. */
  def: string;
  confuse: string[];
}

/** Вопросов в мини-тесте и вариантов в каждом. */
export const QUIZ_SIZE = 5;
export const QUIZ_OPTIONS = 4;

/** Пять терминов для теста: порядок задаёт seed (id теста), поэтому тест не повторяется от попытки к попытке. */
export function pickQuizTerms(ids: string[], seed: string, n = QUIZ_SIZE): string[] {
  return seededShuffle(ids, seed).slice(0, n);
}

/**
 * Варианты ответа: верный термин + отвлекающие. Сначала термины, с которыми его путают (confuse),
 * потом из того же раздела, потом остальные. Формула-дубликат верной не попадает в варианты.
 */
export function quizOptions(term: QuizTerm, all: QuizTerm[], seed: string, count = QUIZ_OPTIONS): string[] {
  const others = all.filter((t) => t.id !== term.id && t.def !== term.def);
  const byId = new Map(others.map((t) => [t.id, t]));
  const confused = term.confuse.filter((id) => byId.has(id));
  const pool = others.filter((t) => !confused.includes(t.id));
  const same = seededShuffle(
    pool.filter((t) => t.branch === term.branch),
    seed + "b",
  ).map((t) => t.id);
  const rest = seededShuffle(
    pool.filter((t) => t.branch !== term.branch),
    seed + "r",
  ).map((t) => t.id);
  const distractors = [...confused, ...same, ...rest].slice(0, count - 1);
  return seededShuffle([term.id, ...distractors], seed + "o");
}
