import "server-only";
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { deleteReceiptsOf } from "@/lib/payments";

const scrypt = promisify(scryptCb) as (password: string, salt: string, keylen: number) => Promise<Buffer>;
const { users, sessions, attempts, answers, reviewItems, reports, lessonProgress, notes, homework, homeworkStudents, lives, reminders, telegramLinks, telegramCodes, telegramNotices } = schema;

export const SESSION_DAYS = 30;

// ---------- пароли ----------

/** scrypt с солью: пароль никогда не хранится в открытом виде. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [algo, salt, hex] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = await scrypt(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---------- сессии ----------

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Создаёт сессию и возвращает токен для cookie. В базе хранится только хэш токена. */
export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({ id: sha256(token), userId, createdAt: now, expiresAt });
  return { token, expiresAt };
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sha256(token)));
}

// ---------- коды кураторов ----------

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // без 0/O и 1/I — их путают при вводе

export async function generateCuratorCode(): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
    const taken = await db.select({ id: users.id }).from(users).where(eq(users.curatorCode, code)).limit(1);
    if (!taken.length) return code;
  }
  throw new Error("Не удалось сгенерировать уникальный код куратора");
}

export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// ---------- гостевой прогресс ----------

/**
 * Переносит прогресс гостя (тренировки, ответы, повторение) в аккаунт при входе с нового устройства.
 * Жалобы и очередь повторения, которые уже есть в аккаунте, не дублируются.
 */
export async function mergeGuestInto(guestId: string, userId: string): Promise<void> {
  if (guestId === userId) return;
  const [guest] = await db.select().from(users).where(eq(users.id, guestId)).limit(1);
  if (!guest || guest.email) return; // это не гость

  await db.update(attempts).set({ userId }).where(eq(attempts.userId, guestId));
  await db.update(answers).set({ userId }).where(eq(answers.userId, guestId));

  const accountReview = await db.select({ q: reviewItems.questionId }).from(reviewItems).where(eq(reviewItems.userId, userId));
  const taken = accountReview.map((r) => r.q);
  if (taken.length) await db.delete(reviewItems).where(and(eq(reviewItems.userId, guestId), inArray(reviewItems.questionId, taken)));
  await db.update(reviewItems).set({ userId }).where(eq(reviewItems.userId, guestId));

  const accountReports = await db.select({ q: reports.questionId }).from(reports).where(eq(reports.userId, userId));
  const reported = accountReports.map((r) => r.q);
  if (reported.length) await db.delete(reports).where(and(eq(reports.userId, guestId), inArray(reports.questionId, reported)));
  await db.update(reports).set({ userId }).where(eq(reports.userId, guestId));

  const accountLessons = await db.select({ tp: lessonProgress.topicId }).from(lessonProgress).where(eq(lessonProgress.userId, userId));
  const read = accountLessons.map((r) => r.tp);
  if (read.length) await db.delete(lessonProgress).where(and(eq(lessonProgress.userId, guestId), inArray(lessonProgress.topicId, read)));
  await db.update(lessonProgress).set({ userId }).where(eq(lessonProgress.userId, guestId));

  await db.delete(users).where(eq(users.id, guestId));
}

/**
 * Полное удаление данных пользователя по его запросу (Закон РК № 94-V, ст. 8 — отзыв согласия).
 * Ученики куратора не удаляются — просто отвязываются.
 */
export async function deleteUserData(userId: string): Promise<void> {
  await db.update(users).set({ curatorId: null }).where(eq(users.curatorId, userId));
  // Всё, что создал куратор, и всё, что адресовано ученику
  await db.delete(notes).where(eq(notes.curatorId, userId));
  await db.delete(notes).where(eq(notes.studentId, userId));
  await db.update(attempts).set({ homeworkId: null }).where(inArray(attempts.homeworkId, db.select({ id: homework.id }).from(homework).where(eq(homework.curatorId, userId))));
  await db.delete(homeworkStudents).where(inArray(homeworkStudents.homeworkId, db.select({ id: homework.id }).from(homework).where(eq(homework.curatorId, userId))));
  await db.delete(homeworkStudents).where(eq(homeworkStudents.studentId, userId));
  await db.delete(homework).where(eq(homework.curatorId, userId));
  await db.delete(lives).where(eq(lives.curatorId, userId));
  await db.delete(reminders).where(eq(reminders.userId, userId));
  // Telegram: снимаем привязку к чату и все следы уведомлений
  await db.delete(telegramLinks).where(eq(telegramLinks.userId, userId));
  await db.delete(telegramCodes).where(eq(telegramCodes.userId, userId));
  await db.delete(telegramNotices).where(eq(telegramNotices.userId, userId));
  await db.delete(lessonProgress).where(eq(lessonProgress.userId, userId));
  await db.delete(reports).where(eq(reports.userId, userId));
  await db.delete(reviewItems).where(eq(reviewItems.userId, userId));
  await db.delete(answers).where(eq(answers.userId, userId));
  await db.delete(attempts).where(eq(attempts.userId, userId));
  await db.delete(sessions).where(eq(sessions.userId, userId));
  await db.delete(schema.subscriptions).where(eq(schema.subscriptions.userId, userId));
  // Аналитика: события аккаунта уходят вместе с ним (явно, не полагаясь только на cascade)
  await db.delete(schema.events).where(eq(schema.events.userId, userId));
  await db.delete(schema.authTokens).where(eq(schema.authTokens.userId, userId));
  await db.update(schema.invites).set({ usedByUserId: null }).where(eq(schema.invites.usedByUserId, userId));
  // Чеки оплаты: файлы с диска и строки (до удаления пользователя — иначе каскад потеряет пути)
  await deleteReceiptsOf(userId);
  await db.delete(users).where(eq(users.id, userId));
}
