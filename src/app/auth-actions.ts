"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  createSession,
  deleteSession,
  deleteUserData,
  generateCuratorCode,
  hashPassword,
  mergeGuestInto,
  normalizeCode,
  SESSION_DAYS,
  verifyPassword,
} from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { GUEST_COOKIE, SESSION_COOKIE, getCurrentUser } from "@/lib/request-context";

/** Данные изменились — сбрасываем кэш страниц, иначе после redirect на тот же адрес экран не обновится. */
function fresh() {
  revalidatePath("/", "layout");
}

const { users } = schema;
const YEAR = 60 * 60 * 24 * 365;

async function setAuthCookies(token: string, userId: string) {
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_DAYS * 24 * 60 * 60 });
  // gid = id аккаунта: если сессия истечёт, proxy не создаст «чужого» гостя поверх аккаунта, а сайт попросит войти
  jar.set(GUEST_COOKIE, userId, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: YEAR });
}

async function findCurator(rawCode: string) {
  const code = normalizeCode(rawCode);
  if (!code) return null;
  const [c] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.curatorCode, code), eq(users.role, "curator")))
    .limit(1);
  return c ?? null;
}

// ---------- регистрация ----------

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.email().max(120).transform((e) => e.toLowerCase().trim()),
    password: z.string().min(8).max(200),
    role: z.enum(["student", "curator"]),
    curatorCode: z.string().max(20).optional(),
    adult: z.enum(["yes", "no"]),
    parentConsent: z.boolean(),
    consent: z.literal(true),
  })
  // Закон РК № 94-V, ст. 8: согласие даёт субъект или его законный представитель
  .refine((d) => d.adult === "yes" || d.parentConsent, { message: "parent" })
  .refine((d) => d.role === "student" || d.adult === "yes", { message: "curator_adult" });

export async function register(formData: FormData) {
  const parsed = registerSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    role: formData.get("role"),
    curatorCode: formData.get("curatorCode") || undefined,
    adult: formData.get("adult"),
    parentConsent: formData.get("parentConsent") === "on",
    consent: formData.get("consent") === "on",
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.message === "parent" ? "parent" : issue.message === "curator_adult" ? "curator_adult" : String(issue.path[0] ?? "form");
    redirect(`/register?error=${field}`);
  }
  const d = parsed.data;

  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, d.email)).limit(1);
  if (taken) redirect("/register?error=email_taken");

  let curatorId: string | null = null;
  if (d.role === "student" && d.curatorCode) {
    const c = await findCurator(d.curatorCode);
    if (!c) redirect("/register?error=bad_code");
    curatorId = c.id;
  }

  const now = new Date();
  const fields = {
    name: d.name,
    email: d.email,
    passwordHash: await hashPassword(d.password),
    role: d.role,
    curatorId,
    curatorCode: d.role === "curator" ? await generateCuratorCode() : null,
    consentAt: now,
    parentConsent: d.adult === "no",
  };

  // Гость становится аккаунтом — его прогресс сохраняется под тем же id
  const me = await getCurrentUser();
  let userId: string;
  if (me && !me.registered) {
    userId = me.id;
    await db
      .insert(users)
      .values({ id: userId, createdAt: now, ...fields })
      .onConflictDoUpdate({ target: users.id, set: fields });
  } else {
    userId = crypto.randomUUID();
    await db.insert(users).values({ id: userId, createdAt: now, ...fields });
  }

  const { token } = await createSession(userId);
  await setAuthCookies(token, userId);
  redirect(d.role === "curator" ? "/curator" : "/me?welcome=1");
}

// ---------- вход / выход ----------

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim()
    .slice(0, 120);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  // 10 попыток за 15 минут на email — защита от перебора паролей
  if (!rateLimit(`login:${email}`, 10, 15 * 60_000)) redirect("/login?error=rate");

  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!u || !(await verifyPassword(password, u.passwordHash))) redirect("/login?error=bad");

  const me = await getCurrentUser();
  if (me && !me.registered) await mergeGuestInto(me.id, u.id);

  const { token } = await createSession(u.id);
  await setAuthCookies(token, u.id);
  redirect(u.role === "curator" ? "/curator" : "/");
}

export async function logout() {
  const jar = await cookies();
  const sid = jar.get(SESSION_COOKIE)?.value;
  if (sid) await deleteSession(sid);
  jar.delete(SESSION_COOKIE);
  jar.delete(GUEST_COOKIE); // proxy выдаст новый гостевой id
  redirect("/");
}

// ---------- куратор ----------

export async function linkCurator(formData: FormData) {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  const c = await findCurator(String(formData.get("curatorCode") ?? ""));
  if (!c) redirect("/me?error=bad_code");
  await db.update(users).set({ curatorId: c.id }).where(eq(users.id, me.id));
  fresh();
  redirect("/me?linked=1");
}

export async function unlinkCurator() {
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login");
  await db.update(users).set({ curatorId: null }).where(eq(users.id, me.id));
  fresh();
  redirect("/me");
}

// ---------- удаление данных ----------

export async function deleteMyData(formData: FormData) {
  const me = await getCurrentUser();
  if (!me) redirect("/");
  if (formData.get("confirm") !== "on") redirect("/me?error=confirm");
  await deleteUserData(me.id);
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(GUEST_COOKIE);
  redirect("/?deleted=1");
}
