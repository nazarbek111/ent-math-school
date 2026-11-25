/**
 * Подсчёт баллов профильного предмета ЕНТ (страница НЦТ «Формат тестирования», page_id=15074):
 *  - один верный из четырёх (25 заданий): 1 балл; контекст (5 заданий): 1 балл каждое;
 *  - соответствие (5 заданий): 2 балла; один или несколько верных (5 заданий): 2 балла.
 *  - Итого 25 + 5 + 10 + 10 = 50 баллов.
 * ДОПУЩЕНИЕ КОМАНДЫ (не из страницы НЦТ): частичное начисление для multiple и matching —
 *  2 балла без ошибок, 1 балл при одной ошибке, 0 при двух и более. Ошибка — выбранный неверный
 *  вариант/пара ИЛИ пропущенный верный вариант/пара. Пункт 18 Правил ЕНТ (приказ № 204) не удалось
 *  открыть из автоматической проверки — сверить вручную.
 */
export type QuestionType = "single" | "multiple" | "matching";

/** Баллы по числу ошибок для multiple и matching (допущение, см. выше). */
function partialPoints(mistakes: number): number {
  return mistakes === 0 ? 2 : mistakes === 1 ? 1 : 0;
}

/**
 * matching: correctPairs — левая часть → верная правая часть; selectedPairs — то же по ответу ученика.
 * Левая часть без ответа считается ошибкой.
 */
export function scoreMatching(correctPairs: Record<string, string>, selectedPairs: Record<string, string>): ScoreResult {
  let mistakes = 0;
  for (const [left, right] of Object.entries(correctPairs)) if (selectedPairs[left] !== right) mistakes++;
  for (const left of Object.keys(selectedPairs)) if (!(left in correctPairs)) mistakes++;
  const answered = Object.keys(selectedPairs).length > 0;
  return { points: answered ? partialPoints(mistakes) : 0, maxPoints: 2, isCorrect: answered && mistakes === 0, mistakes };
}

export interface ScoreResult {
  points: number;
  maxPoints: number;
  isCorrect: boolean;
  mistakes: number;
}

/** Для single и multiple. Соответствие считается через scoreMatching. */
export function scoreAnswer(type: "single" | "multiple", correctIds: string[], selectedIds: string[]): ScoreResult {
  const correct = new Set(correctIds);
  const selected = new Set(selectedIds);

  if (type === "single") {
    const ok = selected.size === 1 && correct.has([...selected][0]);
    return { points: ok ? 1 : 0, maxPoints: 1, isCorrect: ok, mistakes: ok ? 0 : 1 };
  }

  let mistakes = 0;
  for (const id of selected) if (!correct.has(id)) mistakes++;
  for (const id of correct) if (!selected.has(id)) mistakes++;

  const points = selected.size === 0 ? 0 : partialPoints(mistakes);
  return { points, maxPoints: 2, isCorrect: mistakes === 0 && selected.size > 0, mistakes };
}
