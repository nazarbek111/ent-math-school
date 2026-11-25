"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  consumeAuthToken,
  consumeInvite,
  issueAuthToken,
  releaseInvite,
  revokeAllSessions,
} from "@/lib/accounts";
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
import { mailEnabled, publicUrl, sendMail } from "@/lib/mail";
import { rateLimit } from "@/lib/rate-limit";
import { getCurrentUser, getLang, GUEST_COOKIE, SESSION_COOKIE } from "@/lib/request-context";
import { t } from "@/lib/i18n";
import { track } from "@/lib/analytics";
import { can } from "@/lib/plans";
import { getTier, startTrial } from "@/lib/subscriptions";

/** Данные изменились — сбрасываем кэш страниц, иначе после redirect на тот же адрес экран не обновится. */
function fresh() {
  revalidatePath("/", "layout");
}

const { users } = schema;
const YEAR = 60 * 60 * 24 * 365;
const MIN_PASSWORD = 8;

async function setAuthCookies(token: string, userId: string) {
  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_DAYS * 24 * 60 * 60 });
  // gid = id аккаунта: если сессия истечёт, proxy не создаст «чужого» гостя поверх аккаунта, а сайт попросит войти
  jar.set(GUEST_COOKIE, userId, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: YEAR });
}

/** Куратор, которому можно передать ученика: роль curator и не отключён. */
async function findCurator(rawCode: string) {
  const code = normalizeCode(rawCode);
  if (!code) return null;
  const [c] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.curatorCode, code), eq(users.role, "curator"), isNull(users.disabledAt)))
    .limit(1);
  return c ?? null;
}

/** Письмо с одноразовой ссылкой. Текст — из i18n, на языке пользователя. */
async function sendVerifyMail(userId: string, email: string) {
  const lang = await getLang();
  const token = await issueAuthToken(userId, "verify");
  await sendMail(email, t(lang, "mailVerifySubject"), t(lang, "mailVerifyBody", { link: publicUrl(`/verify?token=${token}`) }));
}

// ---------- регистрация ----------

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    email: z.email().max(120).transform((e) => e.toLowerCase().trim()),
    password: z.string().min(MIN_PASSWORD).max(200),
    role: z.enum(["student", "curator"]),
    curatorCode: z.string().max(20).optional(),
    inviteCode: z.string().max(20).optional(),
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
    inviteCode: formData.get("inviteCode") || undefined,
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

  // Гость становится аккаунтом — его прогресс сохраняется под тем же id
  const me = await getCurrentUser();
  const userId = me && !me.registered ? me.id : crypto.randomUUID();

  // Куратор — только по одноразовому инвайту от админа
  if (d.role === "curator") {
    const ok = await consumeInvite(d.inviteCode ?? "", userId);
    if (!ok) redirect("/register?error=bad_invite");
  }

  // С почтой: сначала подтверждение email, а потом привязка к куратору (код можно ввести в профиле)
  const pendingLink = Boolean(curatorId) && mailEnabled();
  if (pendingLink) curatorId = null;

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
    emailVerifiedAt: null,
  };

  try {
    if (me && !me.registered) {
      await db
        .insert(users)
        .values({ id: userId, createdAt: now, ...fields })
        .onConflictDoUpdate({ target: users.id, set: fields });
    } else {
      await db.insert(users).values({ id: userId, createdAt: now, ...fields });
    }
  } catch (e) {
    if (d.role === "curator") await releaseInvite(userId); // инвайт не должен сгореть из-за сбоя
    throw e;
  }

  // Пробная неделя: ученику при регистрации Pro на TRIAL_DAYS дней
  if (d.role === "student") await startTrial(userId, now.getTime());
  await track(userId, "signup", { role: d.role });

  if (mailEnabled()) await sendVerifyMail(userId, d.email);

  const { token } = await createSession(userId);
  await setAuthCookies(token, userId);
  if (d.role === "curator") redirect("/curator");
  redirect(pendingLink ? "/me?welcome=1&pending=1" : "/me?welcome=1");
}

// ---------- вход / выход ----------

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim()
    .slice(0, 120);
  const password = String(formData.get("password") ?? "").slice(0, 200);
  // 10 попыток за 15 минут на email — защита от перебора паролей (счётчик в базе, общий для инстансов)
  if (!(await rateLimit(`login:${email}`, 10, 15 * 60_000))) redirect("/login?error=rate");

  const [u] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  // Отключённый куратор получает ту же ошибку, что и неверный пароль
  if (!u || u.disabledAt || !(await verifyPassword(password, u.passwordHash))) redirect("/login?error=bad");

  const me = await getCurrentUser();
  if (me && !me.registered) await mergeGuestInto(me.id, u.id);

  const { token } = await createSession(u.id);
  await setAuthCookies(token, u.id);
  await track(u.id, "login");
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

/** Выход на всех устройствах: все сессии аккаунта завершаются, включая текущую. */
export async function logoutAll() {
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login");
  await revokeAllSessions(me.id);
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(GUEST_COOKIE);
  redirect("/login?loggedOut=1");
}

// ---------- сброс пароля (письмо, если почта подключена) ----------

export async function requestPasswordReset(formData: FormData) {
  // Без почты путь скрыт: сброс делает админ через /admin
  if (!mailEnabled()) redirect("/login");
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim()
    .slice(0, 120);
  // Одинаковый ответ независимо от того, есть ли аккаунт и не сработал ли лимит — не даём узнать, кто зарегистрирован
  if (email && (await rateLimit(`reset:${email}`, 3, 60 * 60_000))) {
    const [u] = await db.select({ id: users.id, disabledAt: users.disabledAt }).from(users).where(eq(users.email, email)).limit(1);
    if (u && !u.disabledAt) {
      const lang = await getLang();
      const token = await issueAuthToken(u.id, "reset");
      await sendMail(email, t(lang, "mailResetSubject"), t(lang, "mailResetBody", { link: publicUrl(`/reset?token=${token}`) }));
    }
  }
  redirect("/forgot?sent=1");
}

export async function resetPassword(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!token) redirect("/reset?error=invalid");
  if (password.length < MIN_PASSWORD || password.length > 200) redirect(`/reset?error=short&token=${encodeURIComponent(token)}`);

  // Токен гасится только после проверки пароля, иначе опечатка сожжёт ссылку
  const userId = await consumeAuthToken(token, "reset");
  if (!userId) redirect("/reset?error=invalid");

  await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, userId));
  await revokeAllSessions(userId);
  redirect("/login?reset=1");
}

// ---------- подтверждение email ----------

export async function verifyEmail(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const userId = token ? await consumeAuthToken(token, "verify") : null;
  if (!userId) redirect("/verify?error=invalid");
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  fresh();
  const me = await getCurrentUser();
  redirect(me?.id === userId ? "/me?verified=1" : "/login?verified=1");
}

export async function resendVerification() {
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login");
  if (!mailEnabled() || me.emailVerified || !me.email) redirect("/me");
  if (!(await rateLimit(`verify:${me.id}`, 3, 60 * 60_000))) redirect("/me?error=rate");
  await sendVerifyMail(me.id, me.email);
  redirect("/me?resent=1");
}

// ---------- куратор ----------

export async function linkCurator(formData: FormData) {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  // Куратор — функция Pro: без тарифа привязки нет
  if (!can(await getTier(me.id), "pro")) redirect("/plans?feature=pro");
  // С почтой привязка только после подтверждения email
  if (mailEnabled() && !me.emailVerified) redirect("/me?error=verify_first");
  const c = await findCurator(String(formData.get("curatorCode") ?? ""));
  if (!c) redirect("/me?error=bad_code");
  await db.update(users).set({ curatorId: c.id }).where(eq(users.id, me.id));
  await track(me.id, "curator_linked");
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
