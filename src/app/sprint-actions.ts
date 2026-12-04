"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { createSprint, endSprint, answerSprint, type SprintAnswerResult, type StudentCtx } from "@/lib/sprint";
import { getCurrentUser } from "@/lib/request-context";
import type { Answer } from "@/lib/practice";

/** Данные изменились — сбрасываем кэш, иначе после redirect на тот же адрес экран не обновится. */
function fresh() {
  revalidatePath("/", "layout");
}

const startSchema = z.object({ topicId: z.string().min(1).max(64) });

/** Куратор запускает пятиминутку по теме. Ошибки возвращаем в адресе: ?error=… */
export async function createSprintAction(formData: FormData) {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") redirect("/curator");
  const parsed = startSchema.safeParse({ topicId: formData.get("topicId") });
  if (!parsed.success) redirect("/curator/sprint?error=topic");
  const result = await createSprint(me.id, parsed.data.topicId);
  if (!result.ok) redirect(`/curator/sprint?error=${result.error}`);
  fresh();
  redirect(`/curator/sprint/${result.id}`);
}

/** Куратор завершает пятиминутку досрочно. */
export async function endSprintAction(formData: FormData) {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") redirect("/curator");
  const id = String(formData.get("id") ?? "").slice(0, 64);
  await endSprint(me.id, id);
  fresh();
  redirect(`/curator/sprint/${id}`);
}

/** Ответ ученика в пятиминутке. Результат — только принят/ошибка; верно/неверно появится после окончания. */
export async function answerSprintAction(sprintId: string, questionId: string, answer: Answer): Promise<SprintAnswerResult | { ok: false; error: "no_user" | "rate_limited" }> {
  const me = await getCurrentUser();
  if (!me?.registered) return { ok: false, error: "no_user" };
  if (!(await rateLimit(`sprint-answer:${me.id}`, 40, 60_000))) return { ok: false, error: "rate_limited" };
  const student: StudentCtx = { id: me.id, role: me.role, curatorId: me.curatorId };
  return answerSprint(sprintId.slice(0, 64), student, questionId.slice(0, 64), answer);
}
