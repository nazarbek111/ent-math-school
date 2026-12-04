import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { almatyDayStart } from "@/lib/plans";

/**
 * Аналитика пилота без сторонних сервисов (перенос из старого репозитория под SQLite).
 * Белый список: имя события и его props. Всё, чего здесь нет, не записывается.
 * Персональных данных в props нет: ни email, ни имени, ни текста ответов. Пишем только для аккаунтов.
 */
export const EVENT_PROPS = {
  signup: ["role"],
  login: [],
  session_start: [],
  page_view: ["path"],
  task_answered: ["source", "correct"],
  exam_started: ["subject"],
  exam_finished: [],
  ai_explain_used: ["cached"],
  curator_linked: [],
  /** Тренажёр формул: карточка открыта, знает ли ученик (без содержания) */
  formula_reviewed: ["known"],
  /** Мини-тест формул и пятиминутка: kind = formula | sprint */
  quiz_started: ["kind"],
  quiz_answered: ["kind", "correct"],
  /** План до ЕНТ: диагностика пройдена; задание дня закрыто (предмет: math | literacy) */
  diagnostic_done: ["subject"],
  plan_day_done: ["subject"],
  /** Родитель привязан к ученику по коду (без данных о нём) */
  parent_linked: [],
} as const;

export type EventName = keyof typeof EVENT_PROPS;
export type EventProps = Record<string, string | number | boolean>;

/** Максимум байт JSON на одно событие. */
export const MAX_PROPS_BYTES = 2048;

/**
 * Адрес страницы без query и hash; uuid, коды и числа → :id. Так в аналитике нет ничего,
 * по чему можно узнать конкретного человека, класс или домашку.
 */
export function normalizePath(raw: string): string {
  const path = raw.split(/[?#]/)[0] ?? "";
  const segments = path
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)) return ":id";
      if (/^\d+$/.test(segment) || /@|%40/.test(segment)) return ":id";
      return segment.toLowerCase();
    });
  return `/${segments.join("/")}`.slice(0, 200);
}

/** Оставляем только разрешённые ключи и простые значения. null — событие не проходит проверку. */
export function sanitizeProps(name: EventName, props: Record<string, unknown>): EventProps | null {
  const allowed: readonly string[] = EVENT_PROPS[name];
  const out: EventProps = {};
  for (const [key, value] of Object.entries(props)) {
    if (!allowed.includes(key)) continue;
    if (typeof value === "string") out[key] = key === "path" ? normalizePath(value) : value.slice(0, 40);
    else if (typeof value === "number" || typeof value === "boolean") out[key] = value;
    else return null;
  }
  return JSON.stringify(out).length <= MAX_PROPS_BYTES ? out : null;
}

/** Записать событие. Ошибка записи не ломает действие пользователя. Гостей не пишем. */
export async function track(userId: string | null, name: EventName, props: Record<string, unknown> = {}, now = Date.now()): Promise<void> {
  if (!userId || !(name in EVENT_PROPS)) return;
  const clean = sanitizeProps(name, props);
  if (!clean) return;
  try {
    await db.insert(schema.events).values({ userId, name, props: JSON.stringify(clean), createdAt: new Date(now) });
  } catch (error) {
    console.error(JSON.stringify({ level: "error", event: "track_failed", name, message: (error as Error).message.slice(0, 200) }));
  }
}

/**
 * Посещение страницы (вызывается из шапки): страница + «заход за сегодня» по Алматы.
 * session_start — не больше одного в сутки на пользователя: по нему считаем удержание D1 и D7.
 */
export async function recordVisit(userId: string | null, path: string, now = Date.now()): Promise<void> {
  if (!userId) return;
  await track(userId, "page_view", { path }, now);
  try {
    const dayStart = new Date(almatyDayStart(now));
    const [seen] = await db
      .select({ id: schema.events.id })
      .from(schema.events)
      .where(and(eq(schema.events.userId, userId), eq(schema.events.name, "session_start"), gte(schema.events.createdAt, dayStart)))
      .limit(1);
    if (!seen) await track(userId, "session_start", {}, now);
  } catch (error) {
    console.error(JSON.stringify({ level: "error", event: "session_failed", message: (error as Error).message.slice(0, 200) }));
  }
}
