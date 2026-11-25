import "server-only";
import { getEnv } from "@/lib/env";

/** Почта подключена только если задан RESEND_API_KEY. Без него всё работает, а путь с письмами скрыт. */
export function mailEnabled(): boolean {
  return Boolean(getEnv().RESEND_API_KEY);
}

/** Публичная ссылка сайта (для писем). Без APP_URL — относительная, годится только для показа в админке. */
export function publicUrl(path: string): string {
  return `${getEnv().APP_URL ?? ""}${path}`;
}

/**
 * Отправка через Resend (POST https://api.resend.com/emails, Bearer-авторизация).
 * Ошибка не роняет запрос: возвращаем false, текст письма и адрес в лог не пишем.
 */
export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const env = getEnv();
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.RESEND_FROM, to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`[mail] отправка не удалась, статус ${res.status}`);
      return false;
    }
    return true;
  } catch {
    console.error("[mail] отправка не удалась: сеть или таймаут");
    return false;
  }
}
