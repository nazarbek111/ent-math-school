import { getEnv } from "@/lib/env";
import { safeEqual } from "@/lib/secrets";
import { handleUpdate } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/**
 * Вебхук Telegram (включается TELEGRAM_WEBHOOK=1). Telegram присылает секрет в заголовке
 * X-Telegram-Bot-Api-Secret-Token — без совпадения обновление не принимаем.
 */
export async function POST(request: Request) {
  const env = getEnv();
  if (env.TELEGRAM_WEBHOOK !== "1" || !env.TELEGRAM_WEBHOOK_SECRET) return new Response("Not found", { status: 404 });
  const given = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!safeEqual(given, env.TELEGRAM_WEBHOOK_SECRET)) return new Response("Forbidden", { status: 403 });
  const update = await request.json().catch(() => null);
  if (update) await handleUpdate(update).catch(() => console.error("[telegram] webhook: сбой обработки"));
  return new Response("ok");
}
