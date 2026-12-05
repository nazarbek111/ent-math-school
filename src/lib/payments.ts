import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { t, formatDate, type DictKey, type Lang } from "@/lib/i18n";
import { mailEnabled, sendMail, publicUrl } from "@/lib/mail";
import { sendToChat, telegramEnabled } from "@/lib/telegram";
import { alertAdmin } from "@/lib/alerts";
import { isOnlinePayable, PLAN_PRICES_KZT, type PlanId } from "@/lib/plans";
import { activeSubscriptionOf } from "@/lib/subscriptions";
import {
  addMonthAlmaty,
  canApprove,
  canRefund,
  canReject,
  canUploadReceipt,
  paymentCodeFrom,
  receiptProblem,
  RECEIPT_EXT,
  renewalStart,
  sniffReceipt,
  type ReceiptMime,
} from "@/lib/payment-rules";

const { payments, users, subscriptions, telegramLinks } = schema;

const PLAN_NAME_KEY: Record<PlanId, DictKey> = { starter: "planStarterName", pro: "planProName", vip: "planVipName" };

/** Оплата включена, только если задан номер Kaspi. Без него страница оплаты говорит «пока недоступна». */
export function paymentsEnabled(): boolean {
  return Boolean(getEnv().KASPI_PHONE);
}

export function kaspiPhone(): string | null {
  return getEnv().KASPI_PHONE ?? null;
}

/** Каталог чеков. Вне public/: файлы не отдаются статикой, только через админский маршрут. */
export function receiptsDir(): string {
  return path.resolve(getEnv().RECEIPTS_DIR ?? "data/receipts");
}

export type PaymentRow = typeof payments.$inferSelect;

/**
 * Заказ на тариф. Если уже есть неоплаченный заказ на тот же тариф за последние сутки — возвращаем его,
 * чтобы не плодить номера. Код DP-XXXXXX уникален; при коллизии пробуем ещё раз.
 */
export async function createPayment(
  userId: string,
  plan: PlanId,
  consent: boolean,
  now = Date.now(),
): Promise<{ ok: true; payment: PaymentRow } | { ok: false; error: "disabled" | "consent" | "lead_only" }> {
  if (!paymentsEnabled()) return { ok: false, error: "disabled" };
  if (!isOnlinePayable(plan)) return { ok: false, error: "lead_only" };
  if (!consent) return { ok: false, error: "consent" };

  const [open] = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.userId, userId),
        eq(payments.plan, plan),
        eq(payments.status, "awaiting_receipt"),
        sql`${payments.createdAt} > ${now - 24 * 60 * 60 * 1000}`,
      ),
    )
    .orderBy(desc(payments.createdAt))
    .limit(1);
  if (open) return { ok: true, payment: open };

  for (let attempt = 0; attempt < 5; attempt++) {
    const row = {
      id: randomUUID(),
      userId,
      code: paymentCodeFrom(randomBytes(6)),
      plan,
      amountKzt: PLAN_PRICES_KZT[plan],
      status: "awaiting_receipt" as const,
      consentAt: new Date(now),
      createdAt: new Date(now),
    };
    try {
      await db.insert(payments).values(row);
      const [saved] = await db.select().from(payments).where(eq(payments.id, row.id)).limit(1);
      return { ok: true, payment: saved! };
    } catch (e) {
      if (!String(e).includes("UNIQUE")) throw e;
    }
  }
  throw new Error("не удалось выдать уникальный код оплаты");
}

/** Заказ только своего пользователя. Чужой id — null. */
export async function paymentFor(userId: string, id: string): Promise<PaymentRow | null> {
  const [row] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.id, id), eq(payments.userId, userId)))
    .limit(1);
  return row ?? null;
}

export type UploadResult = { ok: true } | { ok: false; error: "not_found" | "closed" | "empty" | "too_big" | "type" | "storage" };

/**
 * Загрузка чека. Тип проверяем по сигнатуре файла, размер — до записи. Имя файла случайное, в базе только путь.
 * Заменить чек можно, пока платёж не закрыт; старый файл удаляем.
 */
export async function uploadReceipt(userId: string, paymentId: string, bytes: Uint8Array, now = Date.now()): Promise<UploadResult> {
  const row = await paymentFor(userId, paymentId);
  if (!row) return { ok: false, error: "not_found" };
  if (!canUploadReceipt(row.status)) return { ok: false, error: "closed" };
  const problem = receiptProblem(bytes.byteLength, bytes.subarray(0, 16));
  if (problem) return { ok: false, error: problem };
  const mime = sniffReceipt(bytes.subarray(0, 16)) as ReceiptMime;

  const name = `${randomBytes(16).toString("hex")}.${RECEIPT_EXT[mime]}`;
  try {
    await mkdir(receiptsDir(), { recursive: true, mode: 0o700 });
    await writeFile(path.join(receiptsDir(), name), bytes, { mode: 0o600 });
  } catch {
    console.error("[payments] не удалось сохранить чек");
    return { ok: false, error: "storage" };
  }

  await db
    .update(payments)
    .set({ status: "on_review", receiptPath: name, receiptMime: mime, receiptBytes: bytes.byteLength, receiptAt: new Date(now), rejectReason: null })
    .where(eq(payments.id, row.id));
  if (row.receiptPath) await removeReceiptFile(row.receiptPath);
  // Сообщение админу не задерживает ответ ученику
  void alertAdmin(`receipt:${row.id}`, `Новый чек на проверку: ${row.code}, тариф ${row.plan}, ${row.amountKzt} ₸`);
  return { ok: true };
}

/** Файл чека для админа. Вызывающий обязан проверить доступ админки. */
export async function readReceipt(paymentId: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const [row] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!row?.receiptPath || !row.receiptMime) return null;
  try {
    return { bytes: new Uint8Array(await readFile(path.join(receiptsDir(), row.receiptPath))), mime: row.receiptMime };
  } catch {
    return null;
  }
}

async function removeReceiptFile(name: string): Promise<void> {
  // Имя — наш случайный файл из uploadReceipt; защита от выхода за каталог
  if (!/^[a-f0-9]{32}\.(jpg|png|pdf)$/.test(name)) return;
  await rm(path.join(receiptsDir(), name), { force: true }).catch(() => undefined);
}

export type DecisionResult = { ok: true } | { ok: false; error: "not_found" | "state" | "reason" };

/**
 * Подтвердить оплату: тариф с даты окончания действующего (продление) или с текущего момента, на месяц.
 * Переход статуса и создание подписки — в одной транзакции; повторное подтверждение не сработает.
 */
export async function approvePayment(paymentId: string, now = Date.now()): Promise<DecisionResult> {
  const [row] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!row) return { ok: false, error: "not_found" };
  if (!canApprove(row.status)) return { ok: false, error: "state" };

  const active = await activeSubscriptionOf(row.userId, now);
  const startsAt = renewalStart(now, active ? active.endsAt.getTime() : null);
  const endsAt = addMonthAlmaty(startsAt);
  const subId = randomUUID();

  const claimed = await db.transaction(async (tx) => {
    const res = await tx
      .update(payments)
      .set({ status: "paid", reviewedAt: new Date(now), subscriptionId: subId, rejectReason: null, studentSeenAt: null })
      .where(and(eq(payments.id, paymentId), eq(payments.status, "on_review")))
      .returning({ id: payments.id });
    if (!res.length) return false;
    await tx.insert(subscriptions).values({
      id: subId,
      userId: row.userId,
      plan: row.plan,
      startsAt: new Date(startsAt),
      endsAt: new Date(endsAt),
      source: "payment",
      createdAt: new Date(now),
    });
    return true;
  });
  if (!claimed) return { ok: false, error: "state" };

  await notifyStudent(row.userId, { ...row, status: "paid" }, { endsAt });
  return { ok: true };
}

/** Отклонить чек с причиной (короткий текст для ученика). */
export async function rejectPayment(paymentId: string, reason: string, now = Date.now()): Promise<DecisionResult> {
  const text = reason.trim().slice(0, 200);
  if (!text) return { ok: false, error: "reason" };
  const [row] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!row) return { ok: false, error: "not_found" };
  if (!canReject(row.status)) return { ok: false, error: "state" };
  const res = await db
    .update(payments)
    .set({ status: "rejected", rejectReason: text, reviewedAt: new Date(now), studentSeenAt: null })
    .where(and(eq(payments.id, paymentId), eq(payments.status, "on_review")))
    .returning({ id: payments.id });
  if (!res.length) return { ok: false, error: "state" };
  await notifyStudent(row.userId, { ...row, status: "rejected", rejectReason: text }, null);
  return { ok: true };
}

/**
 * Возврат: статус refunded, а подписка этого платежа заканчивается сейчас (если ещё не закончилась).
 * Прогресс и история ученика не трогаем — закрывается только доступ по тарифу.
 */
export async function refundPayment(paymentId: string, now = Date.now()): Promise<DecisionResult> {
  const [row] = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
  if (!row) return { ok: false, error: "not_found" };
  if (!canRefund(row.status)) return { ok: false, error: "state" };
  const res = await db
    .update(payments)
    .set({ status: "refunded", refundedAt: new Date(now), studentSeenAt: null })
    .where(and(eq(payments.id, paymentId), eq(payments.status, "paid")))
    .returning({ id: payments.id });
  if (!res.length) return { ok: false, error: "state" };
  if (row.subscriptionId) {
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, row.subscriptionId)).limit(1);
    if (sub) {
      const cut = Math.max(sub.startsAt.getTime(), Math.min(sub.endsAt.getTime(), now));
      await db.update(subscriptions).set({ endsAt: new Date(cut) }).where(eq(subscriptions.id, sub.id));
    }
  }
  await notifyStudent(row.userId, { ...row, status: "refunded" }, null);
  return { ok: true };
}

/** Удаление аккаунта: файлы чеков стираем с диска, строки уйдут каскадом. */
export async function deleteReceiptsOf(userId: string): Promise<void> {
  const rows = await db.select({ receiptPath: payments.receiptPath }).from(payments).where(eq(payments.userId, userId));
  for (const r of rows) if (r.receiptPath) await removeReceiptFile(r.receiptPath);
  await db.delete(payments).where(eq(payments.userId, userId));
}

/** Список для админа: новые сверху, с именем и email (админке показываем всё, что нужно для проверки). */
export async function listPaymentsForAdmin(statuses: PaymentRow["status"][], limit = 100) {
  return db
    .select({
      id: payments.id,
      code: payments.code,
      plan: payments.plan,
      amountKzt: payments.amountKzt,
      status: payments.status,
      createdAt: payments.createdAt,
      receiptAt: payments.receiptAt,
      receiptPath: payments.receiptPath,
      rejectReason: payments.rejectReason,
      reviewedAt: payments.reviewedAt,
      refundedAt: payments.refundedAt,
      name: users.name,
      email: users.email,
    })
    .from(payments)
    .innerJoin(users, eq(payments.userId, users.id))
    .where(inArray(payments.status, statuses))
    .orderBy(desc(payments.createdAt))
    .limit(limit);
}

/** Последние оплаты ученика — для страницы тарифов. */
export async function recentPaymentsOf(userId: string, limit = 5): Promise<PaymentRow[]> {
  return db.select().from(payments).where(eq(payments.userId, userId)).orderBy(desc(payments.createdAt)).limit(limit);
}

/** Решения по оплатам, которые ученик ещё не видел (точка в меню и блок в центре уведомлений). */
export async function unseenPaymentDecisions(userId: string): Promise<PaymentRow[]> {
  return db
    .select()
    .from(payments)
    .where(and(eq(payments.userId, userId), inArray(payments.status, ["paid", "rejected", "refunded"]), isNull(payments.studentSeenAt)))
    .orderBy(desc(payments.createdAt))
    .limit(20);
}

export async function markPaymentDecisionsSeen(userId: string, now = Date.now()): Promise<void> {
  await db
    .update(payments)
    .set({ studentSeenAt: new Date(now) })
    .where(and(eq(payments.userId, userId), isNull(payments.studentSeenAt), inArray(payments.status, ["paid", "rejected", "refunded"])));
}

/**
 * Уведомление ученику о решении: письмо (если настроена почта и есть адрес), Telegram (если привязан)
 * и точка в центре уведомлений (studentSeenAt сбрасывается в null при решении). Ошибка доставки решение не отменяет.
 */
async function notifyStudent(
  userId: string,
  p: Pick<PaymentRow, "code" | "plan" | "status" | "rejectReason">,
  period: { endsAt: number } | null,
): Promise<void> {
  const [u] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  const [link] = telegramEnabled() ? await db.select().from(telegramLinks).where(eq(telegramLinks.userId, userId)).limit(1) : [];

  const keys = {
    paid: ["payMailPaidSubject", "payMailPaidBody"],
    rejected: ["payMailRejectedSubject", "payMailRejectedBody"],
    refunded: ["payMailRefundedSubject", "payMailRefundedBody"],
  } as const;
  const [subjectKey, bodyKey] = keys[p.status as keyof typeof keys];
  const vars = (lang: Lang) => ({
    code: p.code,
    plan: t(lang, PLAN_NAME_KEY[p.plan]),
    until: period ? formatDate(period.endsAt, lang) : "",
    reason: p.rejectReason ?? "",
  });

  if (u?.email && mailEnabled()) {
    const subject = `${t("kz", subjectKey)} · ${t("ru", subjectKey)}`;
    const body = `${t("kz", bodyKey, vars("kz"))}\n\n${t("ru", bodyKey, vars("ru"))}\n\n${publicUrl("/me")}`;
    await sendMail(u.email, subject, body);
  }
  if (link) {
    const lang = link.lang as Lang;
    await sendToChat(link.chatId, t(lang, bodyKey, vars(lang)) + (getEnv().APP_URL ? `\n${getEnv().APP_URL}` : ""));
  }
}
