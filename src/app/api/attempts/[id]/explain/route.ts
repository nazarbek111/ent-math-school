import { NextResponse } from "next/server";
import { z } from "zod";
import { explainMistake } from "@/lib/ai";
import { rateLimit } from "@/lib/rate-limit";
import { getLang, getUserId } from "@/lib/request-context";
import { mathToHtml } from "@/lib/math";

const bodySchema = z.object({ questionId: z.string().min(1).max(64) });
const STATUS = { disabled: 503, budget: 503, not_found: 404, not_answered: 409, upstream: 502, plan_required: 402, unsupported: 400 } as const;

export async function POST(request: Request, ctx: RouteContext<"/api/attempts/[id]/explain">) {
  const { id } = await ctx.params;
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "no_session" }, { status: 401 });
  // ИИ стоит денег: не больше 10 объяснений в минуту на человека
  if (!(await rateLimit(`ai:${userId}`, 10, 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const r = await explainMistake(id, userId, parsed.data.questionId, await getLang());
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: STATUS[r.error] });
  // формулы в ответе ИИ — готовой разметкой (тот же рендер, что и в уроках)
  return NextResponse.json({ ...r, html: mathToHtml(r.text) });
}
