import "server-only";
import { and, desc, eq, gt, gte, inArray, lte, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { almatyDate } from "@/lib/school-rules";
import { activeSubscription, almatyDayStart, can, dailyTaskLimit, freeExamAvailableAt, tierOf, trialEndsAt, TRIAL_PLAN, type Feature, type PlanId, type SubscriptionRow, type Tier } from "@/lib/plans";

const { subscriptions, users, answers, attempts } = schema;

/** Уровень доступа пользователя сейчас. Гость и неизвестный id — free. */
export async function getTier(userId: string | null, now = Date.now()): Promise<Tier> {
  if (!userId) return "free";
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return "free";
  if (u.role === "curator") return "staff";
  const rows = await db
    .select({ plan: subscriptions.plan, startsAt: subscriptions.startsAt, endsAt: subscriptions.endsAt, source: subscriptions.source })
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), lte(subscriptions.startsAt, new Date(now)), gt(subscriptions.endsAt, new Date(now))));
  return tierOf(u.role, activeSubscription(toRows(rows), now));
}

/** Действующая подписка сейчас (или null). Для показа: тариф и дата окончания. */
export async function activeSubscriptionOf(userId: string, now = Date.now()) {
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), lte(subscriptions.startsAt, new Date(now)), gt(subscriptions.endsAt, new Date(now))))
    .orderBy(desc(subscriptions.startsAt))
    .limit(1);
  return row ?? null;
}

/** Есть ли у пользователя доступ к функции прямо сейчас. */
export async function hasFeature(userId: string | null, feature: Feature, now = Date.now()): Promise<boolean> {
  return can(await getTier(userId, now), feature);
}

/**
 * Сколько задач уже решено сегодня (по Алматы) — для лимита бесплатного уровня.
 * Входной тест (диагностика) в лимит не входит: он один раз, и без него плана не будет.
 */
export async function tasksToday(userId: string, now = Date.now()): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)` })
    .from(answers)
    .innerJoin(attempts, eq(answers.attemptId, attempts.id))
    .where(and(eq(answers.userId, userId), gte(answers.answeredAt, new Date(almatyDayStart(now))), sql`${attempts.mode} <> 'diagnostic'`));
  return Number(r?.n ?? 0);
}

/** Осталось задач сегодня: null — без лимита. */
export async function tasksLeftToday(userId: string, now = Date.now()): Promise<number | null> {
  const limit = dailyTaskLimit(await getTier(userId, now));
  if (limit === null) return null;
  return Math.max(0, limit - (await tasksToday(userId, now)));
}

/**
 * Можно ли начать пробник по предмету. С тарифом — всегда; без тарифа — FREE_EXAMS_PER_SUBJECT раз за FREE_EXAM_PERIOD_DAYS.
 * nextAt — когда снова станет доступно (null — уже доступно или нет ограничения).
 */
export async function examAvailability(userId: string, subjectId: string, now = Date.now()): Promise<{ allowed: boolean; nextAt: number | null }> {
  if (can(await getTier(userId, now), "exam")) return { allowed: true, nextAt: null };
  const rows = await db
    .select({ startedAt: attempts.startedAt })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), eq(attempts.mode, "exam"), eq(attempts.subjectId, subjectId)));
  const nextAt = freeExamAvailableAt(
    rows.map((r) => r.startedAt.getTime()),
    now,
  );
  return { allowed: nextAt === null, nextAt };
}

/**
 * Ученики из списка, у которых сейчас действует тариф с доступом к куратору (Pro и выше).
 * Остальные — тариф закончился (или не было): им новые домашки не выдаём.
 */
export async function studentsWithActivePro(ids: string[], now = Date.now()): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = await db
    .select({ userId: subscriptions.userId, plan: subscriptions.plan })
    .from(subscriptions)
    .where(and(inArray(subscriptions.userId, ids), lte(subscriptions.startsAt, new Date(now)), gt(subscriptions.endsAt, new Date(now))));
  return new Set(rows.filter((r) => can(r.plan, "pro")).map((r) => r.userId));
}

/** Все подписки учеников (для пометки «тариф закончился» у куратора). */
export async function subscriptionRowsFor(ids: string[]): Promise<Map<string, SubscriptionRow[]>> {
  const map = new Map<string, SubscriptionRow[]>();
  if (!ids.length) return map;
  const rows = await db
    .select({ userId: subscriptions.userId, plan: subscriptions.plan, startsAt: subscriptions.startsAt, endsAt: subscriptions.endsAt, source: subscriptions.source })
    .from(subscriptions)
    .where(inArray(subscriptions.userId, ids));
  for (const r of rows) map.set(r.userId, [...(map.get(r.userId) ?? []), { plan: r.plan, startsAt: r.startsAt.getTime(), endsAt: r.endsAt.getTime(), source: r.source }]);
  return map;
}

/** Пробная неделя при регистрации ученика: Pro на TRIAL_DAYS суток. */
export async function startTrial(userId: string, now = Date.now()): Promise<void> {
  await db.insert(subscriptions).values({
    id: crypto.randomUUID(),
    userId,
    plan: TRIAL_PLAN,
    startsAt: new Date(now),
    endsAt: new Date(trialEndsAt(now)),
    source: "trial",
    createdAt: new Date(now),
  });
}

/**
 * Выдать тариф вручную (админ). Конец — последний момент указанного дня по Алматы.
 * Возвращает false, если дата некорректна или уже прошла.
 */
export async function grantPlan(userId: string, plan: PlanId, endDate: string, now = Date.now()): Promise<boolean> {
  const endsAt = almatyDate(endDate);
  if (!endsAt || endsAt.getTime() <= now) return false;
  await db.insert(subscriptions).values({
    id: crypto.randomUUID(),
    userId,
    plan,
    startsAt: new Date(now),
    endsAt,
    source: "manual",
    createdAt: new Date(now),
  });
  return true;
}

/** История подписок пользователя, новые сверху. */
export async function subscriptionsOf(userId: string, limit = 10) {
  return db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.startsAt))
    .limit(limit);
}

/** Действующие подписки, которые закончатся в ближайшие `days` дней — для админки. */
export async function endingSoon(days = 7, now = Date.now()) {
  return db
    .select({ userId: subscriptions.userId, plan: subscriptions.plan, endsAt: subscriptions.endsAt, source: subscriptions.source, name: users.name, email: users.email })
    .from(subscriptions)
    .innerJoin(users, eq(subscriptions.userId, users.id))
    .where(and(lte(subscriptions.startsAt, new Date(now)), gt(subscriptions.endsAt, new Date(now)), lte(subscriptions.endsAt, new Date(now + days * 86_400_000))))
    .orderBy(subscriptions.endsAt);
}

/** Найти ученика для выдачи тарифа: по id или по email. */
export async function findUserForPlan(query: string) {
  const q = query.trim();
  if (!q) return null;
  const [u] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users)
    .where(q.includes("@") ? eq(users.email, q.toLowerCase()) : eq(users.id, q))
    .limit(1);
  return u ?? null;
}

function toRows(rows: { plan: PlanId; startsAt: Date; endsAt: Date; source: "manual" | "trial" | "payment" }[]): SubscriptionRow[] {
  return rows.map((r) => ({ plan: r.plan, startsAt: r.startsAt.getTime(), endsAt: r.endsAt.getTime(), source: r.source }));
}
