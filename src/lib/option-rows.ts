import type { ContentQuestion } from "./content-schema";

/** Строка таблицы options (совместима с drizzle insert). */
export interface OptionRow {
  id: string;
  questionId: string;
  textRu: string;
  textKz: string | null;
  isCorrect: boolean;
  sortOrder: number;
  pairRole?: "left" | "right" | null;
  matchOf?: string | null;
  trap?: "sign" | "odz" | "formula" | "calc" | "condition" | null;
}

/**
 * Строки вариантов одного вопроса. Для single/multiple — как раньше.
 * Для matching: сначала строки left (sortOrder 0..n-1), затем строки right: верные по порядку пар,
 * потом лишние (sortOrder n..). У каждой left-строки matchOf = id её верной right-строки.
 * id переиспользуются по sortOrder, чтобы ответы пользователей не ломались при повторной загрузке.
 */
export function buildOptionRows(q: ContentQuestion, existing: { id: string; sortOrder: number }[], newId: () => string): OptionRow[] {
  const idFor = (idx: number) => existing.find((e) => e.sortOrder === idx)?.id ?? newId();

  if (q.type !== "matching") {
    return q.options.map((o, idx) => ({
      id: idFor(idx),
      questionId: q.id,
      textRu: o.ru,
      textKz: o.kz ?? null,
      isCorrect: o.correct,
      sortOrder: idx,
      trap: o.trap ?? null,
    }));
  }

  const pairs = q.pairs ?? [];
  const n = pairs.length;
  const rights = [...pairs.map((p) => ({ text: p.right, correct: true })), ...q.distractors.map((d) => ({ text: d, correct: false }))];
  const rightIds = rights.map((_, i) => idFor(n + i));
  const rows: OptionRow[] = [];
  pairs.forEach((p, i) =>
    rows.push({
      id: idFor(i),
      questionId: q.id,
      textRu: p.left.ru,
      textKz: p.left.kz ?? null,
      isCorrect: true,
      sortOrder: i,
      pairRole: "left",
      matchOf: rightIds[i],
    }),
  );
  rights.forEach((r, i) =>
    rows.push({
      id: rightIds[i],
      questionId: q.id,
      textRu: r.text.ru,
      textKz: r.text.kz ?? null,
      isCorrect: r.correct,
      sortOrder: n + i,
      pairRole: "right",
      matchOf: null,
    }),
  );
  return rows;
}
