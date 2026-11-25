/**
 * Подсчёт баллов в логике профильного предмета ЕНТ:
 *  - один правильный ответ: 1 балл;
 *  - один или несколько правильных: 2 балла без ошибок, 1 балл при одной ошибке, 0 при двух и более.
 *    Ошибка — выбранный неверный вариант ИЛИ невыбранный верный.
 * Правило взято из открытых описаний формата (40 заданий = 50 баллов).
 * Перед запуском сверить с актуальной спецификацией НЦТ: https://testcenter.kz
 */
export type QuestionType = "single" | "multiple";

export interface ScoreResult {
  points: number;
  maxPoints: number;
  isCorrect: boolean;
  mistakes: number;
}

export function scoreAnswer(type: QuestionType, correctIds: string[], selectedIds: string[]): ScoreResult {
  const correct = new Set(correctIds);
  const selected = new Set(selectedIds);

  if (type === "single") {
    const ok = selected.size === 1 && correct.has([...selected][0]);
    return { points: ok ? 1 : 0, maxPoints: 1, isCorrect: ok, mistakes: ok ? 0 : 1 };
  }

  let mistakes = 0;
  for (const id of selected) if (!correct.has(id)) mistakes++;
  for (const id of correct) if (!selected.has(id)) mistakes++;

  const points = selected.size === 0 ? 0 : mistakes === 0 ? 2 : mistakes === 1 ? 1 : 0;
  return { points, maxPoints: 2, isCorrect: mistakes === 0 && selected.size > 0, mistakes };
}
