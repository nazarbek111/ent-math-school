import { NextResponse } from "next/server";
import { readReceipt } from "@/lib/payments";
import { isAdmin } from "@/lib/request-context";

/**
 * Чек оплаты — только для админа. Файлы лежат вне public/, отдаются здесь с no-store.
 * Без админской cookie — 404, чтобы не подтверждать существование заказа.
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/admin/receipts/[id]">) {
  const { id } = await ctx.params;
  if (!(await isAdmin())) return new NextResponse("Not found", { status: 404 });
  const r = await readReceipt(id.slice(0, 64));
  if (!r) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(r.bytes as BodyInit, {
    headers: {
      "Content-Type": r.mime,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
