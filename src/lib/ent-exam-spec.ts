/**
 * Состав пробника профильного предмета «Математика» по спецификации НЦТ «для использования с 2026 года»
 * (docs/source/ent-math-profile-2026-ru.pdf): 40 заданий = 25 один ответ + 5 по контексту + 5 несколько ответов + 5 соответствие.
 * Сложность в одном варианте: А (базовый) 50% → 20, В (средний) 30% → 12, С (высокий) 20% → 8.
 * Баллы: docs/ent-format.md.
 *
 * Чистая логика без БД: вызывающий код перемешивает пул и передаёт сюда.
 * Пока банк не содержит нужных типов, composeProfileExam возвращает shortfall и пробник НЕ переводится на неё.
 */

export type ExamItemType = "single" | "multiple" | "matching";

export interface PoolItem {
  id: string;
  type: ExamItemType;
  difficulty: 1 | 2 | 3;
  /** Группа «по контексту»: все задания с одним contextId идут вместе */
  contextId?: string | null;
}

export const PROFILE_EXAM_SPEC = {
  total: 40,
  single: 25,
  context: 5,
  multiple: 5,
  matching: 5,
  difficulty: { 1: 20, 2: 12, 3: 8 } as const,
} as const;

export type ComposeResult =
  | { ok: true; ids: string[]; difficultyCounts: Record<1 | 2 | 3, number> }
  | { ok: false; shortfall: string[] };

/**
 * Собирает пробник из пула в порядке, переданном вызывающим (он уже перемешал пул детерминированно).
 * Контекст: берётся первый contextId, у которого не меньше 5 заданий в пуле.
 */
export function composeProfileExam(pool: PoolItem[]): ComposeResult {
  const shortfall: string[] = [];
  const used = new Set<string>();
  const ids: string[] = [];

  // 1. Группа по контексту — ровно 5 заданий с одним contextId
  const byContext = new Map<string, PoolItem[]>();
  for (const it of pool) if (it.contextId) byContext.set(it.contextId, [...(byContext.get(it.contextId) ?? []), it]);
  const group = [...byContext.values()].find((g) => g.length >= PROFILE_EXAM_SPEC.context);
  if (!group) {
    shortfall.push(`контекст: нужна группа из ${PROFILE_EXAM_SPEC.context} заданий с одним contextId`);
  } else {
    for (const it of group.slice(0, PROFILE_EXAM_SPEC.context)) {
      used.add(it.id);
      ids.push(it.id);
    }
  }

  // 2. Остальные типы — без заданий из контекстной группы
  const take = (type: ExamItemType, need: number) => {
    const picked = pool.filter((it) => it.type === type && !it.contextId && !used.has(it.id)).slice(0, need);
    if (picked.length < need) shortfall.push(`${type}: нужно ${need}, в банке ${picked.length}`);
    for (const it of picked) {
      used.add(it.id);
      ids.push(it.id);
    }
  };
  take("single", PROFILE_EXAM_SPEC.single);
  take("multiple", PROFILE_EXAM_SPEC.multiple);
  take("matching", PROFILE_EXAM_SPEC.matching);

  if (shortfall.length) return { ok: false, shortfall };

  const difficultyCounts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const id of ids) difficultyCounts[pool.find((p) => p.id === id)!.difficulty]++;
  return { ok: true, ids, difficultyCounts };
}

/**
 * Состав пробника «Математической грамотности» (docs/source/ent-math-literacy-2026-ru.pdf):
 * 10 заданий с одним верным ответом из четырёх, 2 минуты на задание.
 * Сложность в одном варианте: А 50% → 5, В 30% → 3, С 20% → 2.
 * Баллы: 1 за верный ответ, максимум 10 (допущение, docs/ent-format.md).
 */
export const LITERACY_EXAM_SPEC = {
  total: 10,
  difficulty: { 1: 5, 2: 3, 3: 2 } as const,
} as const;

/** Пробник грамотности: одиночные задания по уровням сложности. Нехватка любого уровня — shortfall. */
export function composeLiteracyExam(pool: PoolItem[]): ComposeResult {
  const shortfall: string[] = [];
  const ids: string[] = [];
  const difficultyCounts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  for (const level of [1, 2, 3] as const) {
    const need = LITERACY_EXAM_SPEC.difficulty[level];
    const picked = pool.filter((it) => it.type === "single" && it.difficulty === level).slice(0, need);
    if (picked.length < need) shortfall.push(`сложность ${level}: нужно ${need}, в банке ${picked.length}`);
    for (const it of picked) ids.push(it.id);
    difficultyCounts[level] = picked.length;
  }
  if (shortfall.length) return { ok: false, shortfall };
  return { ok: true, ids, difficultyCounts };
}

export interface SubjectExamConfig {
  /** Число заданий в пробнике */
  size: number;
  /** Максимум баллов за пробник (прогноз) */
  max: number;
  /** Состав по спецификации; без него — случайные size заданий из банка */
  compose?: (pool: PoolItem[]) => ComposeResult;
}

/** Настройки пробника и прогноза по предмету. Ключ — id предмета из content/questions/*.json. */
export const SUBJECT_EXAM: Record<string, SubjectExamConfig> = {
  math: { size: PROFILE_EXAM_SPEC.total, max: 50, compose: composeProfileExam },
  literacy: { size: LITERACY_EXAM_SPEC.total, max: LITERACY_EXAM_SPEC.total, compose: composeLiteracyExam },
};

export function examConfig(subjectId: string): SubjectExamConfig {
  return SUBJECT_EXAM[subjectId] ?? { size: PROFILE_EXAM_SPEC.total, max: 50 };
}
