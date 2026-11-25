import { NextResponse } from "next/server";
import { z } from "zod";
import { REPORT_REASONS } from "@/lib/db/schema";
import { rateLimit } from "@/lib/rate-limit";
import { createReport } from "@/lib/reports";
import { ensureUser, getUserId } from "@/lib/request-context";

const bodySchema = z.object({
  questionId: z.string().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
  comment: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!(await rateLimit(`report:${userId}`, 15, 60 * 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  await ensureUser(userId);
  const ok = await createReport(userId, parsed.data.questionId, parsed.data.reason, parsed.data.comment || null);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
