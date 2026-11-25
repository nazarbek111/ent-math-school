import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** Сроки жизни одноразовых секретов. */
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // инвайт куратора — 7 дней
export const RESET_TTL_MS = 30 * 60 * 1000; // сброс пароля — 30 минут
export const TELEGRAM_CODE_TTL_MS = 15 * 60 * 1000; // код привязки Telegram — 15 минут
export const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // подтверждение email — 24 часа (в брифе не задано, выбрано по умолчанию)

/** Случайный токен для ссылки. В базе хранится только SHA-256 от него. */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Без 0/O и 1/I/L — их путают при переписывании с экрана
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Код приглашения куратора вида ABCDE-FGHJK (10 символов). */
export function newInviteCode(): string {
  const s = Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

/** Приводит ввод к виду без дефисов и пробелов, в верхнем регистре. */
export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Одноразовый секрет можно использовать: не использован и не истёк. */
export function isUsable(row: { expiresAt: number; usedAt: number | null }, now: number): boolean {
  return row.usedAt === null && row.expiresAt > now;
}

/** Сравнение секретов без утечки времени (длина разная — сразу false). */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
