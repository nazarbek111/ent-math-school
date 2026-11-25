/** Чистые правила онлайн-школы — без базы данных, покрыты тестами (tests/school.test.ts). */
import { timingSafeEqual } from "node:crypto";
import type { TopicMastery } from "@/lib/mastery";

const DAY = 24 * 60 * 60 * 1000;
/** Казахстан живёт по UTC+5 */
const ALMATY_OFFSET = 5 * 60 * 60 * 1000;

/** Начало текущей недели (понедельник 00:00 по Алматы) в мс UTC. */
export function weekStart(now = Date.now()): number {
  const local = now + ALMATY_OFFSET;
  const dayStart = local - (((local % DAY) + DAY) % DAY);
  const weekday = (new Date(dayStart).getUTCDay() + 6) % 7; // 0 = понедельник
  return dayStart - weekday * DAY - ALMATY_OFFSET;
}

export type LessonStatus = "new" | "read" | "practice" | "done";

/**
 * Статус урока:
 * new — не открывал; read — прочитал конспект; practice — решает, но тема ещё слабая или мало ответов;
 * done — тема на уровне «хорошо» или «отлично» (≥ 60% по последним ответам, минимум 3 задачи).
 */
export function lessonStatus(read: boolean, m: TopicMastery): LessonStatus {
  if (m.level === "ok" || m.level === "strong") return "done";
  if (m.answered > 0) return "practice";
  return read ? "read" : "new";
}

/** Дата и время, которые вводит куратор, — всегда по Алматы. Срок без времени — до конца дня. */
export function almatyDate(date: string, time = "23:59"): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${date}T${time}:00+05:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Казахстанский мобильный: +7 / 8 / 7 и 10 цифр → +7XXXXXXXXXX. Иначе null. */
export function normalizePhone(raw: string): string | null {
  const p = raw.replace(/[^\d+]/g, "");
  if (!/^(\+7|8|7)\d{10}$/.test(p)) return null;
  return "+7" + p.slice(-10);
}

/** Прогноз балла из 50: среднее по ВСЕМ темам, нерешённые темы = 0. */
export function forecastScore(topicAccuracies: (number | null)[], max = 50): number {
  if (!topicAccuracies.length) return 0;
  const sum = topicAccuracies.reduce<number>((s, a) => s + (a ?? 0), 0);
  return Math.round((sum / topicAccuracies.length) * max);
}

// ---------- домашка, сообщения, напоминания ----------

export const HW_TASKS_MIN = 5;
export const HW_TASKS_MAX = 20;
export const HW_TASKS_DEFAULT = 10;
export const MESSAGE_MAX = 1000;

/** Число задач в домашке: 5–20, иначе — стандартные 10. */
export function clampTaskCount(raw: number | null | undefined): number {
  if (raw === null || raw === undefined || !Number.isInteger(raw)) return HW_TASKS_DEFAULT;
  return Math.min(HW_TASKS_MAX, Math.max(HW_TASKS_MIN, raw));
}

/** Текст сообщения в чате: без пустых строк по краям, 1–1000 символов. null — отклонить. */
export function validateMessage(raw: string): string | null {
  const text = raw.trim().slice(0, MESSAGE_MAX + 1);
  if (!text || text.length > MESSAGE_MAX) return null;
  return text;
}

/**
 * Проверка секрета cron-маршрута: заголовок «Authorization: Bearer <secret>».
 * Сравнение без утечки времени. Без настроенного секрета маршрут всегда закрыт.
 */
export function isCronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Событие попадает в окно напоминания: наступит в ближайшие windowMs, ещё не наступило. */
export function inReminderWindow(now: number, eventAt: number, windowMs: number): boolean {
  return eventAt > now && eventAt - now <= windowMs;
}

/** Напоминание о домашке за сутки до срока и о эфире за час. */
export const REMINDER_HOMEWORK_WINDOW = 24 * 60 * 60 * 1000;
export const REMINDER_LIVE_WINDOW = 60 * 60 * 1000;

/** «Новая» домашка — выдана за последние 3 дня. */
export const HOMEWORK_NEW_MS = 3 * DAY;

/** Домашка «новая»: выдана за последние 3 дня, срок ещё не прошёл. */
export function isNewHomework(now: number, createdAt: number, dueAt: number): boolean {
  return dueAt > now && now - createdAt <= HOMEWORK_NEW_MS;
}
