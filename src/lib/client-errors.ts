import "server-only";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { normalizePath } from "@/lib/analytics";
import { reportClientAlert } from "@/lib/alerts";

/** Ошибки JavaScript из браузера. Без пользователя и без query: только текст, стек и адрес экрана. */
export const ClientErrorInput = z.object({
  message: z.string().min(1).max(500),
  stack: z.string().max(4000).optional(),
  path: z.string().max(500),
});

/** Не больше N записей в минуту на весь процесс: защита от лавины ошибок и от злоупотреблений. */
const WINDOW_MS = 60_000;
const LIMIT = 30;
let windowStart = 0;
let count = 0;
export function takeClientErrorSlot(now = Date.now()): boolean {
  if (now - windowStart >= WINDOW_MS) {
    windowStart = now;
    count = 0;
  }
  if (count >= LIMIT) return false;
  count += 1;
  return true;
}

export async function recordClientError(input: z.infer<typeof ClientErrorInput>, now = Date.now()): Promise<void> {
  await db.insert(schema.clientErrors).values({
    message: input.message.slice(0, 500),
    stack: input.stack?.slice(0, 4000) ?? null,
    path: normalizePath(input.path),
    createdAt: new Date(now),
  });
  // Администратор получает сообщение в Telegram (с дедупликацией); сбой отправки на запись не влияет
  await reportClientAlert(input.message, input.path).catch(() => undefined);
}
