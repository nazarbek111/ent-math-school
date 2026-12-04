"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { answerQuiz, recordFormulaReview, startQuiz, type QuizAnswerResult, type ReviewResult, type Who } from "@/lib/formula-trainer";
import { getLang, ensureUser, getCurrentUser } from "@/lib/request-context";
import { rateLimit } from "@/lib/rate-limit";

/** Гость или аккаунт; строку пользователя создаём при первом действии (как в startAttempt). */
async function currentWho(): Promise<Who | null> {
  const me = await getCurrentUser();
  if (!me) return null;
  await ensureUser(me.id);
  return { id: me.id, registered: me.registered };
}

const reviewSchema = z.object({ termId: z.string().min(1).max(64), known: z.boolean() });

/** Ответ «знаю» / «не знаю» на карточку тренажёра. */
export async function reviewFormulaAction(termId: string, known: boolean): Promise<ReviewResult | { ok: false; error: "no_user" | "rate_limited" }> {
  const parsed = reviewSchema.safeParse({ termId, known });
  if (!parsed.success) return { ok: false, error: "unknown_term" };
  const who = await currentWho();
  if (!who) return { ok: false, error: "no_user" };
  // 120 карточек в минуту — с запасом для человека, мало для перебора
  if (!(await rateLimit(`formula-review:${who.id}`, 120, 60_000))) return { ok: false, error: "rate_limited" };
  return recordFormulaReview(who, parsed.data.termId, parsed.data.known);
}

/** Новый мини-тест; сразу переходим на его страницу. */
export async function startFormulaQuizAction() {
  const who = await currentWho();
  if (!who) redirect("/login?next=formulas");
  const id = await startQuiz(who);
  redirect(`/formulas/quiz/${id}`);
}

/** Ответ на вопрос мини-теста: проверка на сервере, в ответе только итог этого вопроса. */
export async function answerFormulaQuizAction(quizId: string, questionIndex: number, optionIndex: number): Promise<QuizAnswerResult | { ok: false; error: "no_user" | "rate_limited" }> {
  const who = await currentWho();
  if (!who) return { ok: false, error: "no_user" };
  if (!(await rateLimit(`formula-quiz:${who.id}`, 60, 60_000))) return { ok: false, error: "rate_limited" };
  return answerQuiz(quizId.slice(0, 64), who, Math.trunc(questionIndex), Math.trunc(optionIndex), await getLang());
}
