import "server-only";
import { createHash } from "node:crypto";
import { getEnv } from "@/lib/env";
import { sendToChat, telegramEnabled } from "@/lib/telegram";
import { normalizePath } from "@/lib/analytics";

/** Одинаковая ошибка не чаще, чем раз в этот период. */
export const ALERT_THROTTLE_MS = 10 * 60 * 1000;
const MAX_KEYS = 500;
const lastSent = new Map<string, number>();

/**
 * Текст для администратора без персональных данных: email, телефоны, длинные токены и query-строки убираем.
 * Имя из текста ошибки может остаться — поэтому в сообщение кладём только тип ошибки и первую строку.
 */
export function scrubForAlert(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/\+?\d[\d\s()-]{8,}\d/g, "[phone]")
    .replace(/[A-Za-z0-9_-]{24,}/g, "[token]")
    .replace(/\?[^\s)'"]*/g, "")
    .slice(0, 600);
}

/** Ключ дедупликации: одна и та же ошибка на одном экране — один ключ. */
export function alertKey(kind: string, ...parts: string[]): string {
  return `${kind}:${createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 16)}`;
}

/**
 * Сообщение администратору в Telegram. Без ADMIN_TELEGRAM_CHAT_ID или без бота — тихо ничего не делает.
 * Одинаковый ключ — не чаще раза в ALERT_THROTTLE_MS (память процесса; при нескольких инстансах каждый шлёт сам).
 */
export async function alertAdmin(key: string, text: string, now = Date.now()): Promise<boolean> {
  const chat = getEnv().ADMIN_TELEGRAM_CHAT_ID;
  if (!chat || !telegramEnabled()) return false;
  const last = lastSent.get(key);
  if (last !== undefined && now - last < ALERT_THROTTLE_MS) return false;
  if (lastSent.size >= MAX_KEYS) lastSent.clear();
  lastSent.set(key, now);
  const r = await sendToChat(chat, `ENT Math AI: ${scrubForAlert(text)}`);
  return r.status === "ok";
}

/** Ошибка сервера (хук Next onRequestError). Query отрезаем: в ней бывают токены сброса пароля. */
export async function reportServerError(err: unknown, requestPath: string): Promise<void> {
  const e = err instanceof Error ? err : null;
  const name = e?.name ?? "Error";
  const message = (e?.message ?? String(err)).split("\n")[0] ?? "";
  const where = normalizePath(requestPath.split("?")[0] ?? "/");
  await alertAdmin(alertKey("server", name, message, where), `ошибка сервера ${name} на ${where}: ${message}`);
}

/** Ошибка в браузере ученика (сообщение и экран; без пользователя). */
export async function reportClientAlert(message: string, path: string): Promise<void> {
  const where = normalizePath(path);
  await alertAdmin(alertKey("client", message.slice(0, 200), where), `ошибка в браузере на ${where}: ${message.slice(0, 200)}`);
}
