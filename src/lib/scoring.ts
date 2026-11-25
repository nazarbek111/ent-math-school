/**
 * Подсчёт баллов профильного предмета ЕНТ (страница НЦТ «Формат тестирования», page_id=15074):
 *  - один верный из четырёх (25 заданий): 1 балл; контекст (5 заданий): 1 балл каждое;
 *  - соответствие (5 заданий): 2 балла; один или несколько верных (5 заданий): 2 балла.
 * Правило частичных баллов — по статье inbusiness.kz (05.03.2026, со ссылкой на Наццентр):
 *  https://www.inbusiness.kz/ru/last/zadaniya-s-odnim-ili-neskolkimi-pravilnymi-otvetami-na-ent-chto-delat
 *  Данные 2024 года в kazpravda.kz (страница не открылась при проверке), в спецификации 2026 не уточнено.
 *
 * Таблица (K — верных всего в задании, c — выбрано верных, w — выбрано неверных):
 *  - w ≥ 2 → 0; c = 0 → 0 (допущение: одни неверные не дают баллов);
 *  - c = K → 2 без ошибок, 1 с одной ошибкой;
 *  - K = 3, c = 2 → 1; K = 3, c = 1 → 0;
 *  - K = 2, c = 1 → 1.
 * Задания «на соответствие» — всегда 2 верные пары, считаются как K = 2 (каждая пара — один ответ).
 */
export type QuestionType = "single" | "multiple" | "matching";

export interface ScoreResult {
  points: number;
  maxPoints: number;
  isCorrect: boolean;
  mistakes: number;
}

/** Баллы по таблице выше. K — верных всего, c — выбрано верных, w — выбрано неверных. */
export function multiPoints(K: number, c: number, w: number): number {
  if (w >= 2) return 0;
  if (c === 0) return 0;
  if (c === K) return w === 0 ? 2 : 1;
  if (K === 3) return c === 2 ? 1 : 0;
  if (K === 2) return c === 1 ? 1 : 0;
  return 0;
}

/** Для single и multiple. */
export function scoreAnswer(type: "single" | "multiple", correctIds: string[], selectedIds: string[]): ScoreResult {
  const correct = new Set(correctIds);
  const selected = new Set(selectedIds);

  if (type === "single") {
    const ok = selected.size === 1 && correct.has([...selected][0]);
    return { points: ok ? 1 : 0, maxPoints: 1, isCorrect: ok, mistakes: ok ? 0 : 1 };
  }

  const c = [...selected].filter((id) => correct.has(id)).length;
  const w = [...selected].filter((id) => !correct.has(id)).length;
  const K = correct.size;
  const points = multiPoints(K, c, w);
  const mistakes = w + (K - c);
  return { points, maxPoints: 2, isCorrect: mistakes === 0 && selected.size > 0, mistakes };
}

/**
 * matching: correctPairs — левая строка → верная правая; selectedPairs — то же по ответу ученика.
 * Каждая выбранная пара: верная (c), если совпала с верной; иначе неверная (w). K = число верных пар.
 */
export function scoreMatching(correctPairs: Record<string, string>, selectedPairs: Record<string, string>): ScoreResult {
  const K = Object.keys(correctPairs).length;
  let c = 0;
  let w = 0;
  for (const [left, right] of Object.entries(selectedPairs)) {
    if (correctPairs[left] === right) c++;
    else w++;
  }
  const answered = Object.keys(selectedPairs).length > 0;
  const points = answered ? multiPoints(K, c, w) : 0;
  const mistakes = w + (K - c);
  return { points, maxPoints: 2, isCorrect: answered && mistakes === 0, mistakes };
}
