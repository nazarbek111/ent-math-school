/**
 * Повторение по системе Лейтнера — без AI и без платных API.
 * Ошибся → коробка 1, вопрос вернётся завтра.
 * Ответил верно при повторении → следующая коробка, интервал растёт.
 */
export const BOX_INTERVAL_DAYS = [1, 3, 7, 16, 35] as const;
export const MAX_BOX = BOX_INTERVAL_DAYS.length;
const DAY = 24 * 60 * 60 * 1000;

export interface ReviewState {
  box: number;
  dueAt: number;
}

/** prev = null — вопроса ещё нет в очереди. Возвращает null, если в очередь добавлять не нужно. */
export function nextReviewState(prev: ReviewState | null, correct: boolean, now: number): ReviewState | null {
  if (!correct) return { box: 1, dueAt: now + BOX_INTERVAL_DAYS[0] * DAY };
  if (!prev) return null; // верно с первого раза — не засоряем повторение
  const box = Math.min(prev.box + 1, MAX_BOX);
  return { box, dueAt: now + BOX_INTERVAL_DAYS[box - 1] * DAY };
}
