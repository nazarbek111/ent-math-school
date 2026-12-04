import { getEnv } from "@/lib/env";
import { mailEnabled } from "@/lib/mail";
import { dispatchTelegram, sendReminders } from "@/lib/school";
import { isCronAuthorized } from "@/lib/school-rules";
import { pollUpdates, sendParentReports, telegramEnabled } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/**
 * Cron: напоминания (центр уведомлений + письма), Telegram-уведомления, опрос входящих Telegram.
 * Вызывать раз в 10–15 минут:
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://<сайт>/api/cron/reminders
 * Без CRON_SECRET маршрут закрыт (404). Неверный секрет — 401.
 * Каждый блок в своём try: сбой Telegram не мешает напоминаниям и наоборот.
 */
export async function GET(request: Request) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return new Response("Not found", { status: 404 });
  if (!isCronAuthorized(request.headers.get("authorization"), secret)) return new Response("Unauthorized", { status: 401 });

  const result: Record<string, unknown> = { mail: mailEnabled() };
  try {
    result.reminders = await sendReminders();
  } catch {
    console.error("[cron] напоминания: сбой");
    result.reminders = "error";
  }
  if (telegramEnabled()) {
    try {
      result.telegramIncoming = await pollUpdates();
      result.telegramSent = (await dispatchTelegram()).sent;
      result.parentReports = await sendParentReports();
    } catch {
      console.error("[cron] telegram: сбой");
      result.telegram = "error";
    }
  }
  return Response.json(result);
}
