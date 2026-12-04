import "server-only";
import { and, eq } from "drizzle-orm";
import { sha256 } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { pick, type Lang } from "@/lib/i18n";
import { track } from "@/lib/analytics";
import { can } from "@/lib/plans";
import { getTier } from "@/lib/subscriptions";
import { aiBudgetAllows, estimateTokens, recordAiUsage } from "@/lib/ai-budget";

const { attempts, answers, questions, options, aiExplanations } = schema;

/**
 * ИИ-объяснение ошибки. Любой OpenAI-совместимый API (OpenAI, OpenRouter, Groq и др.):
 *   AI_API_KEY, AI_MODEL — обязательно; AI_BASE_URL — по умолчанию https://api.openai.com/v1
 * Безопасность и этика (Задание 6):
 *  - верный ответ всегда берётся из банка задач, ИИ его не определяет;
 *  - в запрос не уходят имя, email и любые данные ученика — только задача и выбранные варианты;
 *  - ответ кэшируется: одна и та же ошибка объясняется один раз (экономия денег).
 */
export function aiEnabled(): boolean {
  return Boolean(process.env.AI_API_KEY && process.env.AI_MODEL);
}

type ExplainResult = { ok: true; text: string; cached: boolean } | { ok: false; error: "disabled" | "budget" | "not_found" | "not_answered" | "upstream" | "plan_required" | "unsupported" };

export async function explainMistake(attemptId: string, userId: string, questionId: string, lang: Lang): Promise<ExplainResult> {
  // ИИ — платная функция (starter и выше). Проверка в библиотеке, а не только в UI.
  if (!can(await getTier(userId), "ai")) return { ok: false, error: "plan_required" };
  if (!aiEnabled()) return { ok: false, error: "disabled" };

  const [a] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
    .limit(1);
  if (!a) return { ok: false, error: "not_found" };
  // В пробнике разбор только после сдачи — иначе это подсказка во время экзамена
  if (a.mode === "exam" && !a.finishedAt) return { ok: false, error: "not_answered" };

  const [ans] = await db
    .select()
    .from(answers)
    .where(and(eq(answers.attemptId, a.id), eq(answers.questionId, questionId)))
    .limit(1);
  if (!ans) return { ok: false, error: "not_answered" };

  const [q] = await db.select().from(questions).where(eq(questions.id, questionId)).limit(1);
  if (!q) return { ok: false, error: "not_found" };
  const opts = await db.select().from(options).where(eq(options.questionId, questionId));

  // Разбор ИИ — только для одиночного и множественного выбора. Соответствие хранится парами (объект) и пока не объясняется.
  const parsed: unknown = JSON.parse(ans.selected);
  if (!Array.isArray(parsed)) return { ok: false, error: "unsupported" };
  const selected = (parsed as string[]).sort();
  const key = sha256([questionId, selected.join(","), lang].join("|"));
  const [hit] = await db.select().from(aiExplanations).where(eq(aiExplanations.key, key)).limit(1);
  if (hit) {
    await track(userId, "ai_explain_used", { cached: true });
    return { ok: true, text: hit.text, cached: true };
  }

  const txt = (ru: string, kz: string | null) => pick(lang, ru, kz).text;
  const correct = opts.filter((o) => o.isCorrect).map((o) => txt(o.textRu, o.textKz));
  const chosen = opts.filter((o) => selected.includes(o.id)).map((o) => txt(o.textRu, o.textKz));
  const language = lang === "kz" ? "казахском" : "русском";

  const system = [
    "Ты — репетитор по математике, готовишь школьника Казахстана к ЕНТ.",
    `Отвечай на ${language} языке, просто и дружелюбно, до 120 слов.`,
    "Верный ответ уже известен и проверен — НЕ спорь с ним и не предлагай другой.",
    "Объясни: 1) где именно ошибка в выбранном ответе; 2) решение по шагам; 3) короткое правило, чтобы не ошибиться снова.",
    "Без LaTeX и Markdown: формулы пиши обычными символами (x², √, π, ≤).",
  ].join("\n");
  const user = [
    `Задача: ${txt(q.promptRu, q.promptKz)}`,
    `Варианты: ${opts.map((o) => txt(o.textRu, o.textKz)).join("; ")}`,
    `Верный ответ: ${correct.join(", ")}`,
    `Ученик выбрал: ${chosen.join(", ")}`,
    `Короткий разбор из банка задач: ${txt(q.explanationRu, q.explanationKz)}`,
  ].join("\n");

  // Месячный лимит расходов: при исчерпании ИИ временно недоступен, админу сообщение
  if (!(await aiBudgetAllows())) return { ok: false, error: "budget" };

  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL!;
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.AI_API_KEY}` },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 400,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      console.error("AI upstream error", res.status, (await res.text()).slice(0, 300));
      return { ok: false, error: "upstream" };
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return { ok: false, error: "upstream" };
    // Учёт расходов: токены из ответа провайдера, а если их нет — оценка по длине текста
    const promptTokens = data.usage?.prompt_tokens ?? estimateTokens(system + user);
    const completionTokens = data.usage?.completion_tokens ?? estimateTokens(text);
    // Учёт не должен потерять уже готовое объяснение: сбой записи только в лог
    await recordAiUsage(model, promptTokens, completionTokens, data.usage === undefined).catch(() => console.error("[ai] не записан учёт расходов"));
    await db.insert(aiExplanations).values({ key, text, model, createdAt: new Date() }).onConflictDoNothing();
    await track(userId, "ai_explain_used", { cached: false });
    return { ok: true, text, cached: false };
  } catch (e) {
    console.error("AI request failed", e);
    return { ok: false, error: "upstream" };
  }
}
