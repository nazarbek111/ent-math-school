import { NextResponse } from "next/server";
import { z } from "zod";
import { submitAnswer } from "@/lib/practice";
import { rateLimit } from "@/lib/rate-limit";
import { getUserId, getLang } from "@/lib/request-context";

const bodySchema = z.object({
  questionId: z.string().min(1).max(64),
  optionIds: z.array(z.uuid()).min(1).max(8),
});

const STATUS: Record<string, number> = { not_found: 404, not_in_attempt: 400, bad_options: 400, already_answered: 409 };

export async function POST(request: Request, ctx: RouteContext<"/api/attempts/[id]/answer">) {
  const { id } = await ctx.params;
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "no_session" }, { status: 401 });

  // 40 ответов в минуту — с запасом для живого ученика, мало для перебора
  if (!(await rateLimit(`answer:${userId}`, 40, 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const result = await submitAnswer(id, userId, parsed.data.questionId, parsed.data.optionIds, await getLang());
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 400 });
  return NextResponse.json(result);
}
