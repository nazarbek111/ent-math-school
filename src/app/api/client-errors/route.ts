import { NextResponse } from "next/server";
import { ClientErrorInput, recordClientError, takeClientErrorSlot } from "@/lib/client-errors";

export const dynamic = "force-dynamic";

/** Лог клиентских JS-ошибок. Пользователя не определяем: это не нужно для починки. */
export async function POST(request: Request) {
  if (!takeClientErrorSlot()) return new NextResponse(null, { status: 429 });
  const parsed = ClientErrorInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  await recordClientError(parsed.data);
  return new NextResponse(null, { status: 204 });
}
