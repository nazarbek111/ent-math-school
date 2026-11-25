import { NextResponse } from "next/server";
import { z } from "zod";
import { submitAnswer, type Answer } from "@/lib/practice";
import { rateLimit } from "@/lib/rate-limit";
import { getUserId, getLang } from "@/lib/request-context";

/** Либо optionIds (single/multiple), либо pairs (matching: левая строка → правый вариант) */
const bodySchema = z
  .object({
    questionId: z.string().min(1).max(64),
    optionIds: z.array(z.uuid()).max(8).optional(),
    pairs: z.record(z.uuid(), z.uuid()).optional(),
  })
  .refine((b) => (b.optionIds?.length ?? 0) > 0 || (b.pairs !== undefined && Object.keys(b.pairs).length > 0), "empty");

/** 402 — нужен тариф или дневной лимит бесплатного уровня исчерпан */
const STATUS: Record<string, number> = { not_found: 404, not_in_attempt: 400, bad_options: 400, already_answered: 409, daily_limit: 402, plan_required: 402 };

export async function POST(request: Request, ctx: RouteContext<"/api/attempts/[id]/answer">) {
  const { id } = await ctx.params;
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "no_session" }, { status: 401 });

  // 40 ответов в минуту — с запасом для живого ученика, мало для перебора
  if (!(await rateLimit(`answer:${userId}`, 40, 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const answer: Answer = parsed.data.pairs ? { pairs: parsed.data.pairs } : { optionIds: parsed.data.optionIds ?? [] };
  const result = await submitAnswer(id, userId, parsed.data.questionId, answer, await getLang());
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 400 });
  return NextResponse.json(result);
}
