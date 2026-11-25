/**
 * Статистика активности по дням. Дни считаем по времени Алматы (UTC+5),
 * иначе ответ в 2 часа ночи «уезжал» бы в предыдущий день.
 */
export const TZ_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY = 86_400_000;

export function dayKey(ts: number): number {
  return Math.floor((ts + TZ_OFFSET_MS) / DAY);
}

/** Серия: сколько дней подряд был хотя бы один ответ, считая с сегодня (или со вчера, если сегодня ещё не занимался). */
export function streak(days: Set<number>, today: number): number {
  let d = days.has(today) ? today : today - 1;
  let n = 0;
  while (days.has(d)) {
    n++;
    d--;
  }
  return n;
}

export interface HeatCell {
  day: number;
  count: number;
  /** 0 — пусто, 1..4 — интенсивность */
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
}

/** Сетка «как на GitHub»: weeks колонок по 7 дней, последняя колонка — текущая неделя (пн–вс). */
export function heatmap(counts: Map<number, number>, today: number, weeks: number): HeatCell[][] {
  // День недели: dayKey 0 = 1970-01-01 — четверг. Понедельник = 0.
  const weekday = (d: number) => (d + 3) % 7;
  const lastMonday = today - weekday(today);
  const firstMonday = lastMonday - (weeks - 1) * 7;
  const cols: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let i = 0; i < 7; i++) {
      const day = firstMonday + w * 7 + i;
      const count = counts.get(day) ?? 0;
      const level = count === 0 ? 0 : count < 5 ? 1 : count < 10 ? 2 : count < 20 ? 3 : 4;
      col.push({ day, count, level, isFuture: day > today });
    }
    cols.push(col);
  }
  return cols;
}
