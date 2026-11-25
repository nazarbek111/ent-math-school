import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Проверка для балансировщика и docker healthcheck: отвечает ли процесс и доступна ли база.
 * 200 — всё в порядке; 503 — база недоступна. Персональных данных не отдаёт.
 */
export async function GET() {
  try {
    await db.run(sql`SELECT 1`);
    return NextResponse.json({ status: "ok", db: "ok" });
  } catch {
    console.error(JSON.stringify({ level: "error", event: "health_db_failed" }));
    return NextResponse.json({ status: "error", db: "error" }, { status: 503 });
  }
}
