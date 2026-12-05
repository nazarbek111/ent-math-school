/**
 * «Кому нужно внимание сегодня» в кабинете куратора. Чистая функция без БД: покрыта tests/attention.test.ts.
 * Причины — только то, что куратор может сделать сегодня: напомнить, написать, разобрать тему.
 */
export type AttentionReason =
  | { kind: "overdue"; count: number }
  | { kind: "inactive"; days: number | null }
  | { kind: "lowAccuracy"; accuracy: number }
  | { kind: "unread"; count: number }
  | { kind: "planEnded" };

export interface AttentionInput {
  lastAt: number | null;
  week: number;
  accuracy: number | null;
  overdueHomework: number;
  unread: number;
  planEndedAt: number | null;
}

const DAY = 24 * 60 * 60 * 1000;
/** Не заходил дольше — пора написать */
export const INACTIVE_DAYS = 3;
/** Ниже этой точности за всё время — тема «не заходит» (только если ответов достаточно, чтобы судить) */
export const LOW_ACCURACY = 0.6;
export const LOW_ACCURACY_MIN_ANSWERS = 10;

export function attentionReasons(s: AttentionInput, totalAnswers: number, now: number): AttentionReason[] {
  const out: AttentionReason[] = [];
  if (s.unread > 0) out.push({ kind: "unread", count: s.unread });
  if (s.overdueHomework > 0) out.push({ kind: "overdue", count: s.overdueHomework });
  if (!s.lastAt) out.push({ kind: "inactive", days: null });
  else if (now - s.lastAt > INACTIVE_DAYS * DAY) out.push({ kind: "inactive", days: Math.floor((now - s.lastAt) / DAY) });
  if (s.accuracy !== null && totalAnswers >= LOW_ACCURACY_MIN_ANSWERS && s.accuracy < LOW_ACCURACY) out.push({ kind: "lowAccuracy", accuracy: s.accuracy });
  if (s.planEndedAt) out.push({ kind: "planEnded" });
  return out;
}

/** Сначала те, у кого больше причин; при равенстве — кто дольше не заходил; потом по имени. */
export function sortByAttention<T extends { name: string; lastAt: number | null; reasons: AttentionReason[] }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => b.reasons.length - a.reasons.length || (a.lastAt ?? 0) - (b.lastAt ?? 0) || a.name.localeCompare(b.name),
  );
}
