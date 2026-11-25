import { NextResponse } from "next/server";
import { z } from "zod";
import { finishExam, type Answer } from "@/lib/practice";
import { rateLimit } from "@/lib/rate-limit";
import { getUserId } from "@/lib/request-context";

/** Ответы пробника пачкой: optionIds для single/multiple или pairs для matching */
const bodySchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(64),
        optionIds: z.array(z.uuid()).max(8).optional(),
        pairs: z.record(z.uuid(), z.uuid()).optional(),
      }),
    )
    .max(60),
});

const STATUS: Record<string, number> = { not_found: 404, not_exam: 400, finished: 409, plan_required: 402 };

export async function POST(request: Request, ctx: RouteContext<"/api/attempts/[id]/finish">) {
  const { id } = await ctx.params;
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!(await rateLimit(`finish:${userId}`, 10, 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const submitted = parsed.data.answers.map((a) => ({
    questionId: a.questionId,
    answer: (a.pairs ? { pairs: a.pairs } : { optionIds: a.optionIds ?? [] }) as Answer,
  }));
  const result = await finishExam(id, userId, submitted);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 400 });
  return NextResponse.json(result);
}
