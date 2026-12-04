import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { t, type Lang } from "@/lib/i18n";
import { hashToken, newToken, TELEGRAM_CODE_TTL_MS } from "@/lib/secrets";
import { buildWeeklyReport, consumeParentCode, dueParentLinks, formatWeeklyReport, isReportDay, markParentReported, removeParentChat } from "@/lib/parent-report";
import { almatyDateKey } from "@/lib/plan-rules";

const { users, telegramLinks, telegramCodes, telegramState } = schema;

/** Telegram включён, только если задан токен. Без него всё Telegram скрыто в интерфейсе. */
export function telegramEnabled(): boolean {
  return Boolean(getEnv().TELEGRAM_BOT_TOKEN);
}

export type TgResult = { status: "ok"; body: unknown } | { status: "blocked" } | { status: "error" };

/**
 * Вызов Telegram Bot API. Токен — только в адресе запроса; в логи не пишем ни адрес, ни ответ целиком.
 * «blocked» — бот заблокирован пользователем или чата нет: привязку надо снять.
 */
export async function tgCall(method: string, payload: Record<string, unknown>): Promise<TgResult> {
  const token = getEnv().TELEGRAM_BOT_TOKEN;
  if (!token) return { status: "error" };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; description?: string; result?: unknown } | null;
    if (res.ok && body?.ok) return { status: "ok", body: body.result };
    const desc = (body?.description ?? "").toLowerCase();
    if (res.status === 403 || (res.status === 400 && desc.includes("chat not found"))) return { status: "blocked" };
    console.error(`[telegram] ${method}: статус ${res.status}`);
    return { status: "error" };
  } catch {
    console.error(`[telegram] ${method}: сеть или таймаут`);
    return { status: "error" };
  }
}

/** Отправка текста в чат. */
export async function sendToChat(chatId: string, text: string): Promise<TgResult> {
  return tgCall("sendMessage", { chat_id: chatId, text, disable_web_page_preview: true });
}

let botUsername: string | null = null;

/** Имя бота для deep link t.me/<bot>?start=… — спрашиваем у Telegram один раз за процесс. */
export async function getBotUsername(): Promise<string | null> {
  if (!telegramEnabled()) return null;
  if (botUsername) return botUsername;
  const r = await tgCall("getMe", {});
  const name = r.status === "ok" ? (r.body as { username?: string }).username : undefined;
  if (name) botUsername = name;
  return botUsername;
}

/** Одноразовый код привязки. Старые неиспользованные коды этого ученика гасим. Возвращает сам код один раз. */
export async function createLinkCode(userId: string, lang: Lang, now = Date.now()): Promise<string | null> {
  if (!telegramEnabled()) return null;
  await db.delete(telegramCodes).where(and(eq(telegramCodes.userId, userId), isNull(telegramCodes.usedAt)));
  const code = newToken();
  await db.insert(telegramCodes).values({
    codeHash: hashToken(code),
    userId,
    lang,
    createdAt: new Date(now),
    expiresAt: new Date(now + TELEGRAM_CODE_TTL_MS),
  });
  return code;
}

/**
 * Погасить код из /start. Код работает один раз и только 15 минут. Привязка — к ученику из кода.
 * Прежний чат этого ученика и прежний ученик этого чата отвязываются.
 */
export async function consumeLinkCode(code: string, chatId: string, now = Date.now()): Promise<Lang | null> {
  const hash = hashToken(code);
  const [row] = await db
    .select()
    .from(telegramCodes)
    .where(and(eq(telegramCodes.codeHash, hash), isNull(telegramCodes.usedAt), gt(telegramCodes.expiresAt, new Date(now))))
    .limit(1);
  if (!row) return null;
  // Код одноразовый: помечаем использованным условно — если уже погашен параллельно, второй не пройдёт
  const claimed = await db
    .update(telegramCodes)
    .set({ usedAt: new Date(now) })
    .where(and(eq(telegramCodes.codeHash, hash), isNull(telegramCodes.usedAt)))
    .returning({ h: telegramCodes.codeHash });
  if (!claimed.length) return null;

  const [u] = await db.select({ role: users.role, disabledAt: users.disabledAt }).from(users).where(eq(users.id, row.userId)).limit(1);
  if (!u || u.role !== "student" || u.disabledAt) return null;

  await db.delete(telegramLinks).where(eq(telegramLinks.chatId, chatId));
  await db.delete(telegramLinks).where(eq(telegramLinks.userId, row.userId));
  await db.insert(telegramLinks).values({ userId: row.userId, chatId, lang: row.lang, linkedAt: new Date(now) });
  return row.lang;
}

/** Отвязка со стороны сайта. */
export async function unlinkUser(userId: string) {
  await db.delete(telegramLinks).where(eq(telegramLinks.userId, userId));
}

/** Отвязка по чату: команда /stop или бот заблокирован. Касается и ученика, и родителя. */
export async function unlinkChat(chatId: string) {
  await db.delete(telegramLinks).where(eq(telegramLinks.chatId, chatId));
  await removeParentChat(chatId);
}

export async function linkFor(userId: string) {
  const [r] = await db.select().from(telegramLinks).where(eq(telegramLinks.userId, userId)).limit(1);
  return r ? { chatId: r.chatId, lang: r.lang } : null;
}

/** Обработка одного обновления Telegram. Отвечаем только на /start и /stop. */
export async function handleUpdate(update: unknown): Promise<void> {
  const msg = (update as { message?: { text?: string; chat?: { id?: number | string } } })?.message;
  const text = msg?.text?.trim();
  const chatId = msg?.chat?.id !== undefined ? String(msg.chat.id) : null;
  if (!text || !chatId) return;

  if (text === "/stop" || text.startsWith("/stop@")) {
    await unlinkChat(chatId);
    await sendToChat(chatId, `${t("kz", "tgStopped")}\n\n${t("ru", "tgStopped")}`);
    return;
  }
  const m = /^\/start(?:@\S+)?(?:\s+(\S+))?$/.exec(text);
  if (!m) return;
  if (!m[1]) {
    await sendToChat(chatId, `${t("kz", "tgHelp")}\n\n${t("ru", "tgHelp")}`);
    return;
  }
  // Сначала код родителя (отчёты); если он не подходит — код ученика (уведомления).
  const parent = await consumeParentCode(m[1], chatId);
  if (parent) {
    await sendToChat(chatId, t(parent.lang, "tgParentLinked"));
    return;
  }
  const lang = await consumeLinkCode(m[1], chatId);
  if (lang) await sendToChat(chatId, t(lang, "tgLinked"));
  else await sendToChat(chatId, `${t("kz", "tgBadCode")}\n\n${t("ru", "tgBadCode")}`);
}

/**
 * Опрос входящих через getUpdates (без публичного HTTPS). Offset храним в БД, чтобы
 * каждое обновление обрабатывалось один раз. При включённом вебхуке опрос не нужен и не работает.
 */
export async function pollUpdates(): Promise<number> {
  if (!telegramEnabled() || getEnv().TELEGRAM_WEBHOOK === "1") return 0;
  const [row] = await db.select().from(telegramState).where(eq(telegramState.key, "offset")).limit(1);
  const offset = row ? Number(row.value) : 0;
  const r = await tgCall("getUpdates", { offset, limit: 100, timeout: 0, allowed_updates: ["message"] });
  if (r.status !== "ok") return 0;
  const updates = (r.body as { update_id: number }[]) ?? [];
  for (const u of updates) await handleUpdate(u);
  if (updates.length) {
    const next = String(Math.max(...updates.map((u) => u.update_id)) + 1);
    await db
      .insert(telegramState)
      .values({ key: "offset", value: next })
      .onConflictDoUpdate({ target: telegramState.key, set: { value: next } });
  }
  return updates.length;
}

/**
 * Воскресная сводка родителям: один отчёт на подключённый чат в неделю (по Алматы).
 * Бот заблокирован или чат пропал — привязку снимаем. Сбой отправки — попробуем в следующий запуск крона.
 */
export async function sendParentReports(now = Date.now()): Promise<{ sent: number; removed: number; failed: number }> {
  const out = { sent: 0, removed: 0, failed: 0 };
  if (!telegramEnabled() || !isReportDay(now)) return out;
  const today = almatyDateKey(now);
  for (const link of await dueParentLinks(today)) {
    const report = await buildWeeklyReport(link.studentId, link.lang, now);
    const r = await sendToChat(link.chatId, formatWeeklyReport(report, link.lang));
    if (r.status === "ok") {
      await markParentReported(link.chatId, today);
      out.sent++;
    } else if (r.status === "blocked") {
      await removeParentChat(link.chatId);
      out.removed++;
    } else {
      out.failed++;
    }
  }
  return out;
}
