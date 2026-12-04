/**
 * Оплата переводом на Kaspi — чистые правила без базы (покрыты tests/payment-rules.test.ts).
 * Поток: создать заказ (код DP-XXXXXX) → перевод на KASPI_PHONE с кодом в комментарии → загрузка чека
 * → «на проверке» → админ подтверждает или отклоняет → тариф включается. Возврат закрывает тариф.
 */
import type { PaymentStatus } from "@/lib/db/schema";
import { almatyDateKey, dayDiff } from "@/lib/plan-rules";

/** Алфавит без похожих символов (0/O, 1/I): код диктуют и пишут вручную. 32 символа — ровно 256/8, без смещения. */
export const PAYMENT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Код заказа из 6 случайных байт. */
export function paymentCodeFrom(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += PAYMENT_CODE_ALPHABET[bytes[i]! % 32];
  return `DP-${s}`;
}

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

export type ReceiptMime = "image/jpeg" | "image/png" | "application/pdf";
export const RECEIPT_EXT: Record<ReceiptMime, string> = { "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };

/**
 * Тип файла по содержимому (сигнатура), а не по имени и не по заголовку браузера.
 * Принимаем только jpg, png и pdf.
 */
export function sniffReceipt(head: Uint8Array): ReceiptMime | null {
  const starts = (sig: number[]) => sig.every((b, i) => head[i] === b);
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  return null;
}

export type ReceiptProblem = "empty" | "too_big" | "type";

/** Проверка файла чека до записи на диск. null — файл годится. */
export function receiptProblem(bytes: number, head: Uint8Array): ReceiptProblem | null {
  if (bytes <= 0) return "empty";
  if (bytes > RECEIPT_MAX_BYTES) return "too_big";
  if (!sniffReceipt(head)) return "type";
  return null;
}

/** Загружать (или заменить) чек можно, пока платёж не закрыт. */
export function canUploadReceipt(status: PaymentStatus): boolean {
  return status === "awaiting_receipt" || status === "on_review" || status === "rejected";
}

export const canApprove = (status: PaymentStatus) => status === "on_review";
export const canReject = (status: PaymentStatus) => status === "on_review";
export const canRefund = (status: PaymentStatus) => status === "paid";

/**
 * Начало нового периода оплаты: сразу, либо когда кончится действующий тариф (продление).
 * Так повторная оплата не «съедает» оставшиеся дни.
 */
export function renewalStart(now: number, activeEndsAt: number | null): number {
  return activeEndsAt !== null && activeEndsAt > now ? activeEndsAt : now;
}

const ALMATY_OFFSET = 5 * 60 * 60 * 1000;

/**
 * Прибавить месяц по календарю Алматы: то же время суток, тот же день месяца (или последний день, если месяца короче).
 */
export function addMonthAlmaty(ms: number): number {
  const local = new Date(ms + ALMATY_OFFSET);
  const day = local.getUTCDate();
  const target = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 1, local.getUTCHours(), local.getUTCMinutes(), local.getUTCSeconds(), local.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.getTime() - ALMATY_OFFSET;
}

/** Срок возврата по публичной оферте: 7 дней с даты оплаты (см. /terms, пункт 7; черновик, юрист не согласовал). */
export const REFUND_OFFER_DAYS = 7;

/**
 * Сколько дней прошло с оплаты, по календарю Алматы. Отсчёт — от загрузки чека (receiptAt),
 * без чека — от создания заявки. Только показывает админу; возврат этим не блокируется.
 */
export function daysSincePayment(from: number, now: number): number {
  return Math.max(0, dayDiff(almatyDateKey(from), almatyDateKey(now)));
}
