"use server";

import { timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { createAttempt } from "@/lib/practice";
import { resolveReport } from "@/lib/reports";
import { ADMIN_COOKIE, ensureUser, getUserId, isAdmin, LANG_COOKIE, THEME_COOKIE } from "@/lib/request-context";

/** Данные изменились — сбрасываем кэш страниц, иначе после redirect на тот же адрес экран не обновится. */
function fresh() {
  revalidatePath("/", "layout");
}

const YEAR = 60 * 60 * 24 * 365;

function safeBack(formData: FormData) {
  const back = String(formData.get("back") ?? "/");
  return back.startsWith("/") && !back.startsWith("//") ? back : "/";
}

export async function setLang(formData: FormData) {
  const lang = formData.get("lang") === "ru" ? "ru" : "kz";
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: YEAR, sameSite: "lax" });
  redirect(safeBack(formData));
}

export async function setTheme(formData: FormData) {
  const v = formData.get("theme");
  const theme = v === "dark" || v === "light" ? v : "system";
  (await cookies()).set(THEME_COOKIE, theme, { path: "/", maxAge: YEAR, sameSite: "lax" });
  redirect(safeBack(formData));
}

const startSchema = z.object({
  mode: z.enum(["topic", "mixed", "review", "exam"]),
  subjectId: z.string().max(64).optional(),
  topicId: z.string().max(64).optional(),
});

export async function startAttempt(formData: FormData) {
  const parsed = startSchema.safeParse({
    mode: formData.get("mode"),
    subjectId: formData.get("subjectId") || undefined,
    topicId: formData.get("topicId") || undefined,
  });
  if (!parsed.success) redirect("/");

  const userId = await getUserId();
  // Нет cookie (первый заход) или аккаунт без активной сессии — просим войти
  if (!userId) redirect("/login?next=practice");
  await ensureUser(userId);

  const id = await createAttempt(userId, parsed.data);
  if (!id) redirect(parsed.data.mode === "review" ? "/review" : "/");
  redirect(parsed.data.mode === "exam" ? `/exam/${id}` : `/practice/${id}`);
}

// ---------- админка ----------

export async function adminLogin(formData: FormData) {
  const expected = process.env.ADMIN_TOKEN;
  const given = String(formData.get("token") ?? "");
  if (!expected || expected.length < 12) redirect("/");
  // Два счётчика. По IP: 5 попыток за 15 минут — основная защита от перебора.
  // Общий мягкий: 50 за 15 минут — на случай распределённого перебора.
  // Чужой перебор с других IP не блокирует админа, пока не исчерпан общий лимит.
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "unknown").split(",")[0].trim().slice(0, 64) || "unknown";
  if (!(await rateLimit(`admin-login:ip:${ip}`, 5, 15 * 60_000))) redirect("/admin?error=rate");
  if (!(await rateLimit("admin-login:all", 50, 15 * 60_000))) redirect("/admin?error=rate");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) redirect("/admin?error=1");
  (await cookies()).set(ADMIN_COOKIE, given, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/admin",
    maxAge: 60 * 60 * 8,
  });
  redirect("/admin");
}

export async function adminResolveReport(formData: FormData) {
  if (!(await isAdmin())) redirect("/admin");
  const id = String(formData.get("id") ?? "");
  if (id) await resolveReport(id);
  fresh();
  redirect("/admin");
}
