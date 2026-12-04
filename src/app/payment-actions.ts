"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createPayment, uploadReceipt } from "@/lib/payments";
import { PLAN_IDS, type PlanId } from "@/lib/plans";
import { getCurrentUser } from "@/lib/request-context";
import { RECEIPT_MAX_BYTES } from "@/lib/payment-rules";

/** Страницы, которые меняются после оплаты. Вызывать перед redirect (см. CLAUDE.md). */
function fresh() {
  revalidatePath("/", "layout");
}

/** Оплату создаёт только зарегистрированный ученик (куратор и так имеет доступ; гость не может привязать оплату). */
async function requireStudent() {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  return me;
}

const createSchema = z.object({ plan: z.enum(PLAN_IDS) });

/** «Оплатить» на тарифе: создаём заказ с кодом и открываем инструкцию. Согласие с офертой — обязательно. */
export async function createPaymentAction(formData: FormData) {
  const me = await requireStudent();
  const parsed = createSchema.safeParse({ plan: formData.get("plan") });
  if (!parsed.success) redirect("/plans");
  const consent = formData.get("consent") === "on";
  const r = await createPayment(me.id, parsed.data.plan as PlanId, consent);
  if (!r.ok) redirect(`/plans?pay=${r.error}`);
  fresh();
  redirect(`/plans/pay/${r.payment.id}`);
}

/** Загрузка чека. Размер проверяем до чтения файла; тип и содержимое — в uploadReceipt. */
export async function uploadReceiptAction(paymentId: string, formData: FormData) {
  const me = await requireStudent();
  const id = String(paymentId).slice(0, 64);
  const file = formData.get("receipt");
  if (!(file instanceof File) || file.size === 0) redirect(`/plans/pay/${id}?error=empty`);
  if (file.size > RECEIPT_MAX_BYTES) redirect(`/plans/pay/${id}?error=too_big`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const r = await uploadReceipt(me.id, id, bytes);
  fresh();
  if (!r.ok) redirect(`/plans/pay/${id}?error=${r.error}`);
  redirect(`/plans/pay/${id}?sent=1`);
}
