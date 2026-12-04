"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isPlanSubject, savePlanDates, skipDiagnostic, startDailyTask, startDiagnostic } from "@/lib/study-plan";
import { ensureUser, getUserId } from "@/lib/request-context";
import { PROFILE_SUBJECT } from "@/lib/practice";
import { TRAP_TYPES } from "@/lib/db/schema";
import { startTrapTraining } from "@/lib/traps";

/** Данные изменились — сбрасываем кэш страниц, иначе после redirect на тот же адрес экран не обновится. */
function fresh() {
  revalidatePath("/", "layout");
}

function planUrl(subject: string, extra = "") {
  return `/plan?subject=${encodeURIComponent(subject)}${extra}`;
}

/** Дата ЕНТ и цель. Ошибки возвращаются в адрес страницы, а не падают. */
export async function savePlanAction(formData: FormData) {
  const subject = String(formData.get("subject") ?? "");
  if (!isPlanSubject(subject)) redirect("/plan");
  const userId = await getUserId();
  if (!userId) redirect("/login?next=plan");
  await ensureUser(userId);

  const parsed = z
    .object({ examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), targetScore: z.coerce.number().int() })
    .safeParse({ examDate: formData.get("examDate"), targetScore: formData.get("targetScore") });
  if (!parsed.success) redirect(planUrl(subject, "&error=date"));

  const err = await savePlanDates(userId, subject, parsed.data);
  if (err) redirect(planUrl(subject, `&error=${err}`));
  fresh();
  redirect(planUrl(subject, "&saved=1"));
}

/** Диагностика: 20 заданий по профилю. Незакрытую не создаём заново — открываем. */
export async function beginDiagnosticAction() {
  const userId = await getUserId();
  if (!userId) redirect("/login?next=plan");
  await ensureUser(userId);
  const id = await startDiagnostic(userId);
  if (!id) redirect(planUrl(PROFILE_SUBJECT, "&error=diagnostic"));
  fresh();
  redirect(`/plan/diagnostic/${id}`);
}

export async function skipDiagnosticAction() {
  const userId = await getUserId();
  if (!userId) redirect("/login?next=plan");
  await ensureUser(userId);
  await skipDiagnostic(userId);
  fresh();
  redirect(planUrl(PROFILE_SUBJECT, "&skipped=1"));
}

/** Задание на сегодня: одно на день по Алматы. Если уже выполнено — возвращаем на план. */
export async function beginDailyAction(formData: FormData) {
  const subject = String(formData.get("subject") ?? "");
  if (!isPlanSubject(subject)) redirect("/plan");
  const userId = await getUserId();
  if (!userId) redirect("/login?next=plan");
  await ensureUser(userId);
  const day = await startDailyTask(userId, subject);
  if (!day) redirect(planUrl(subject, "&error=nodate"));
  fresh();
  if (day.completed) redirect(planUrl(subject, "&done=1"));
  redirect(`/practice/${day.attemptId}`);
}

/** Тренировка по типу ошибки: из «моих частых ошибок» в профиле. */
export async function startTrapAction(formData: FormData) {
  const trap = String(formData.get("trap") ?? "");
  if (!(TRAP_TYPES as readonly string[]).includes(trap)) redirect("/me");
  const userId = await getUserId();
  if (!userId) redirect("/login?next=me");
  await ensureUser(userId);
  const id = await startTrapTraining(userId, trap as (typeof TRAP_TYPES)[number]);
  if (!id) redirect("/me?trap=empty");
  fresh();
  redirect(`/practice/${id}`);
}
