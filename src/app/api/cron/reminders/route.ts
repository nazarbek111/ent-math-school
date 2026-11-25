import { getEnv } from "@/lib/env";
import { sendReminders } from "@/lib/school";
import { isCronAuthorized } from "@/lib/school-rules";
import { mailEnabled } from "@/lib/mail";

export const dynamic = "force-dynamic";

/**
 * Напоминания: домашка за сутки и эфир за час (создаются в центре уведомлений, письма — если есть почта).
 * Вызывать раз в 10–15 минут:
 *   curl -H "Authorization: Bearer $CRON_SECRET" https://<сайт>/api/cron/reminders
 * Без CRON_SECRET маршрут закрыт (404). Неверный секрет — 401.
 */
export async function GET(request: Request) {
  const secret = getEnv().CRON_SECRET;
  if (!secret) return new Response("Not found", { status: 404 });
  if (!isCronAuthorized(request.headers.get("authorization"), secret)) return new Response("Unauthorized", { status: 401 });

  // Напоминания создаются всегда; письма — только если настроена почта
  const result = await sendReminders();
  return Response.json({ mail: mailEnabled(), ...result });
}
