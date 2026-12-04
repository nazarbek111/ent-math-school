import { seededShuffle } from "@/lib/shuffle";

/**
 * Правила плана до ЕНТ, диагностики и «задания на сегодня». Чистые функции: без БД и без времени.
 * Даты — строки yyyy-mm-dd по календарю Алматы (UTC+5, без перехода на летнее время).
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const ALMATY_OFFSET_MS = 5 * 60 * 60 * 1000;

/**
 * Разделы профиля в порядке спецификации НЦТ (10 разделов, sectionRu в content/questions/math.json).
 * Раздел — это группа тем (18 тем); диагностика берёт задания по разделам, а не по темам.
 */
export const PROFILE_SECTION_ORDER = [
  "Числа",
  "Уравнения",
  "Системы уравнений",
  "Неравенства",
  "Системы неравенств",
  "Последовательности",
  "Математическое моделирование и анализ",
  "Планиметрия",
  "Стереометрия",
  "Векторы и преобразования в пространстве",
] as const;

/**
 * Диагностика: 2 задания на раздел, всего 20. Уровни по разделам (1 = А, 2 = В, 3 = С):
 * А — 10 (50%), В — 6 (30%), С — 4 (20%), как в спецификации.
 */
export const DIAGNOSTIC_PATTERN: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, 1],
  [1, 1],
  [1, 2],
  [1, 2],
  [1, 2],
  [1, 2],
  [2, 2],
  [3, 3],
  [3, 3],
];
export const DIAGNOSTIC_SIZE = 20;

/** Задание на день: 10 заданий × 2 минуты ≈ 20 минут. Совпадает с бесплатным лимитом (FREE_TASKS_PER_DAY = 10). */
export const DAILY_SIZE = 10;
export const DAILY_MISTAKES_MAX = 4;
/** Оставляем столько заданий на «новое» из тем, которые ещё не решались (если есть) */
export const DAILY_FRESH_MIN = 2;

/** Граница полос разделов: как в освоении (mastery.ts) */
export const BAND_WEAK_BELOW = 0.6;
export const BAND_STRONG_FROM = 0.85;

/** Дата yyyy-mm-dd по календарю Алматы для момента now (мс UTC). */
export function almatyDateKey(now: number): string {
  return new Date(now + ALMATY_OFFSET_MS).toISOString().slice(0, 10);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Сдвиг даты на n дней (n может быть отрицательным). */
export function dayAdd(key: string, n: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Разница в днях b − a. */
export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** Понедельник недели, в которую входит дата. */
export function weekStartKey(key: string): string {
  const dow = new Date(`${key}T00:00:00Z`).getUTCDay(); // 0 — воскресенье
  return dayAdd(key, -((dow + 6) % 7));
}

export function isSunday(key: string): boolean {
  return new Date(`${key}T00:00:00Z`).getUTCDay() === 0;
}

/**
 * Серия: сколько дней подряд с выполненным заданием. Сегодня может быть ещё не сделано —
 * тогда серия считается со вчера, но не сбрасывается.
 */
export function streakDays(completedDays: string[], today: string): number {
  const set = new Set(completedDays);
  let cursor = set.has(today) ? today : dayAdd(today, -1);
  let n = 0;
  while (set.has(cursor)) {
    n++;
    cursor = dayAdd(cursor, -1);
  }
  return n;
}

/** Проверка даты ЕНТ и цели. null — всё верно; иначе код ошибки для i18n. */
export function validatePlanInput(input: { examDate: string; targetScore: number; max: number; today: string }): "date" | "target" | null {
  if (!DATE_RE.test(input.examDate)) return "date";
  const diff = dayDiff(input.today, input.examDate);
  // NaN (несуществующая дата вроде 2026-13-01) не проходит ни одно сравнение — отсекаем явно
  if (!Number.isFinite(diff) || diff < 1 || diff > 365) return "date";
  if (!Number.isInteger(input.targetScore) || input.targetScore < 0 || input.targetScore > input.max) return "target";
  return null;
}

export type Band = "unknown" | "weak" | "mid" | "strong";

export function bandOf(accuracy: number | null): Band {
  if (accuracy === null) return "unknown";
  if (accuracy < BAND_WEAK_BELOW) return "weak";
  if (accuracy < BAND_STRONG_FROM) return "mid";
  return "strong";
}

/** Самые слабые темы с известной точностью, по возрастанию. */
export function weakestTopics<T extends { topicId: string; accuracy: number | null }>(list: T[], n = 3): T[] {
  return list
    .filter((t) => t.accuracy !== null)
    .sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0) || a.topicId.localeCompare(b.topicId))
    .slice(0, n);
}

export interface PoolItem {
  id: string;
  topicId: string;
  /** Раздел спецификации темы (sectionRu) */
  sectionRu: string;
  difficulty: number;
}

/**
 * Диагностика из банка: по паттерну на раздел. Если нужного уровня в разделе нет — берём любой
 * другой вопрос раздела и считаем это в shortfall (видно в ответе, как у пробника).
 */
export function composeDiagnostic(pool: PoolItem[], seed: string): { ids: string[]; shortfall: number } {
  const used = new Set<string>();
  const ids: string[] = [];
  let shortfall = 0;
  PROFILE_SECTION_ORDER.forEach((section, idx) => {
    const levels = DIAGNOSTIC_PATTERN[idx] ?? [2, 2];
    const shuffled = seededShuffle(
      pool.filter((p) => p.sectionRu === section),
      `${seed}:${section}`,
    );
    for (const level of levels) {
      const exact = shuffled.find((p) => !used.has(p.id) && p.difficulty === level);
      const any = exact ?? shuffled.find((p) => !used.has(p.id));
      if (!exact) shortfall++;
      if (any) {
        used.add(any.id);
        ids.push(any.id);
      }
    }
  });
  return { ids, shortfall };
}

/**
 * Задание на день. Состав:
 *  1) ошибки: до DAILY_MISTAKES_MAX заданий, где последний ответ был неверным;
 *  2) слабые темы: по кругу от самой слабой, сначала нерешённые задания;
 *  3) остаток — свежие задания из других тем.
 * Темы без ответов считаются средними (0.5), чтобы их тоже трогать.
 * Порядок в итоге перемешан по seed, чтобы задания одной темы не шли подряд.
 */
export function composeDailyTask(input: {
  pool: PoolItem[];
  topicAccuracy: Record<string, number | null>;
  mistakeIds: string[];
  answeredIds: Set<string>;
  size?: number;
  seed: string;
}): { ids: string[]; mistakes: number; weakTopics: string[] } {
  const size = input.size ?? DAILY_SIZE;
  const inPool = new Map(input.pool.map((p) => [p.id, p]));
  const used = new Set<string>();
  const picked: string[] = [];
  const take = (id: string) => {
    used.add(id);
    picked.push(id);
  };

  const mistakes = input.mistakeIds.filter((id) => inPool.has(id)).slice(0, Math.min(DAILY_MISTAKES_MAX, size));
  mistakes.forEach(take);

  const topicsByWeakness = [...new Set(input.pool.map((p) => p.topicId))].sort((a, b) => {
    const wa = input.topicAccuracy[a] ?? 0.5;
    const wb = input.topicAccuracy[b] ?? 0.5;
    return wa - wb || a.localeCompare(b);
  });
  const weakTopics = topicsByWeakness.filter((t) => (input.topicAccuracy[t] ?? 0.5) < BAND_STRONG_FROM).slice(0, 3);

  const quota = Math.max(0, size - picked.length - DAILY_FRESH_MIN);
  const bucket = (topic: string) => {
    const items = input.pool.filter((p) => p.topicId === topic && !used.has(p.id));
    const fresh = items.filter((p) => !input.answeredIds.has(p.id));
    const seen = items.filter((p) => input.answeredIds.has(p.id));
    return [...seededShuffle(fresh, `${input.seed}:${topic}:f`), ...seededShuffle(seen, `${input.seed}:${topic}:s`)];
  };
  const buckets = new Map(topicsByWeakness.map((t) => [t, bucket(t)]));
  // Сначала слабые темы, по одному заданию по кругу, пока не набрали квоту
  const target = mistakes.length + quota;
  const circle = weakTopics.length ? weakTopics : topicsByWeakness;
  let progressed = true;
  while (picked.length < target && progressed) {
    progressed = false;
    for (const topic of circle) {
      if (picked.length >= target) break;
      const next = (buckets.get(topic) ?? []).find((p) => !used.has(p.id));
      if (next) {
        take(next.id);
        progressed = true;
      }
    }
  }
  // Остаток — из всех тем, свежие первыми
  for (const topic of topicsByWeakness) {
    for (const p of buckets.get(topic) ?? []) {
      if (picked.length >= size) break;
      if (!used.has(p.id)) take(p.id);
    }
  }

  return { ids: seededShuffle(picked, `${input.seed}:order`).slice(0, size), mistakes: mistakes.length, weakTopics };
}

/** Частоты типов ловушек: тип → сколько раз ученик его выбрал. Сортировка по убыванию. */
export function countTraps(traps: (string | null)[]): { trap: string; count: number }[] {
  const map = new Map<string, number>();
  for (const t of traps) if (t) map.set(t, (map.get(t) ?? 0) + 1);
  return [...map.entries()].map(([trap, count]) => ({ trap, count })).sort((a, b) => b.count - a.count || a.trap.localeCompare(b.trap));
}
