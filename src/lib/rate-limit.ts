import { sql, lt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { hashToken } from "@/lib/secrets";

const { rateLimits } = schema;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Лимит запросов в таблице rate_limits: одна атомарная операция на каждый вызов,
 * поэтому работает на нескольких инстансах сервера (счётчик общий, в базе).
 * true — запрос разрешён, false — лимит исчерпан.
 */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const now = Date.now();
  const fresh = now + windowMs;
  // В базе — хэш ключа: ключи бывают с email, а ПД в счётчиках не храним
  const k = hashToken(key);
  const [row] = await db
    .insert(rateLimits)
    .values({ key: k, count: 1, resetAt: fresh })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} <= ${now} THEN ${fresh} ELSE ${rateLimits.resetAt} END`,
      },
    })
    .returning({ count: rateLimits.count });

  // Иногда чистим давно истёкшие окна, чтобы таблица не росла
  if (Math.random() < 0.02) await db.delete(rateLimits).where(lt(rateLimits.resetAt, now - DAY));

  return row.count <= limit;
}
