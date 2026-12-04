import { NextResponse } from "next/server";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { sprintForCurator } from "@/lib/sprint";

/** Поллинг монитора пятиминутки (куратор). Чужую или несуществующую пятиминутку не отдаём. */
export async function GET(_request: Request, ctx: RouteContext<"/api/curator/sprints/[id]">) {
  const { id } = await ctx.params;
  const headers = { "Cache-Control": "no-store" };
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") return NextResponse.json({ error: "forbidden" }, { status: 403, headers });
  const payload = await sprintForCurator(me.id, id.slice(0, 64), await getLang(), Date.now());
  if (!payload) return NextResponse.json({ error: "not_found" }, { status: 404, headers });
  return NextResponse.json(payload, { headers });
}
