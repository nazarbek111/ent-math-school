import { NextResponse } from "next/server";
import { z } from "zod";
import { saveExamDraft, type Answer } from "@/lib/practice";
import { rateLimit } from "@/lib/rate-limit";
import { getUserId } from "@/lib/request-context";

/**
 * Черновик пробника. Ответ — только то, что выбрано: без проверки и без сведений о правильности.
 * Пустой выбор (ни optionIds, ни pairs) — снимает черновик по заданию.
 */
const bodySchema = z.object({
  questionId: z.string().min(1).max(64),
  optionIds: z.array(z.uuid()).max(8).optional(),
  pairs: z.record(z.uuid(), z.uuid()).optional(),
});

const STATUS: Record<string, number> = { not_found: 404, not_in_attempt: 400, bad_options: 400, not_exam: 400, finished: 409 };

export async function POST(request: Request, ctx: RouteContext<"/api/attempts/[id]/draft">) {
  const { id } = await ctx.params;
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "no_session" }, { status: 401 });
  // Ученик переключает варианты быстро; лимит — от случайного зацикливания, не от живого выбора
  if (!(await rateLimit(`draft:${userId}`, 240, 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const { questionId } = parsed.data;
  const selected: Answer | null = parsed.data.pairs
    ? { pairs: parsed.data.pairs }
    : parsed.data.optionIds?.length
      ? { optionIds: parsed.data.optionIds }
      : null;
  const result = await saveExamDraft(id, userId, questionId, selected);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] ?? 400 });
  return NextResponse.json({ ok: true });
}
