import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { sha256 } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import type { Role } from "@/lib/db/schema";
import { DEFAULT_LANG, type Lang } from "@/lib/i18n";
import { ADMIN_TOKEN_MIN } from "@/lib/env";

export const GUEST_COOKIE = "gid";
export const SESSION_COOKIE = "sid";
export const LANG_COOKIE = "lang";
export const THEME_COOKIE = "theme";
export const ADMIN_COOKIE = "admin";

export type Theme = "system" | "light" | "dark";

export async function getTheme(): Promise<Theme> {
  const v = (await cookies()).get(THEME_COOKIE)?.value;
  return v === "light" || v === "dark" ? v : "system";
}

/** Админка включается только если задан ADMIN_TOKEN (≥ ADMIN_TOKEN_MIN символов) и cookie совпадает с ним. */
export async function isAdmin(): Promise<boolean> {
  const expected = process.env.ADMIN_TOKEN;
  const given = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!expected || expected.length < ADMIN_TOKEN_MIN || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return v === "ru" || v === "kz" ? v : DEFAULT_LANG;
}

export interface CurrentUser {
  id: string;
  registered: boolean;
  name: string | null;
  email: string | null;
  role: Role;
  curatorId: string | null;
  curatorCode: string | null;
  emailVerified: boolean;
}

/**
 * Кто сейчас на сайте. Порядок:
 * 1) действующая сессия (cookie sid) → аккаунт;
 * 2) гостевой id (cookie gid, ставит proxy.ts) → гость.
 * Гостевой id, который уже стал аккаунтом, без сессии не работает — нужен вход по паролю.
 * cache() — один запрос к базе на HTTP-запрос, сколько бы раз функцию ни вызвали.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const { users, sessions } = schema;

  const sid = jar.get(SESSION_COOKIE)?.value;
  if (sid && TOKEN_RE.test(sid)) {
    const [row] = await db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.id, sha256(sid)), gt(sessions.expiresAt, new Date())))
      .limit(1);
    // Отключённый куратор не входит, даже с живой сессией
    if (row && !row.user.disabledAt) {
      const u = row.user;
      return {
        id: u.id,
        registered: true,
        name: u.name,
        email: u.email,
        role: u.role,
        curatorId: u.curatorId,
        curatorCode: u.curatorCode,
        emailVerified: Boolean(u.emailVerifiedAt),
      };
    }
  }

  const gid = jar.get(GUEST_COOKIE)?.value;
  if (!gid || !UUID_RE.test(gid)) return null;
  const [u] = await db.select().from(users).where(eq(users.id, gid)).limit(1);
  if (u?.email) return null; // это уже аккаунт — без сессии не пускаем
  return { id: gid, registered: false, name: null, email: null, role: "student", curatorId: null, curatorCode: null, emailVerified: false };
});

/** id текущего пользователя (аккаунт или гость). null — если cookie нет или надо войти заново. */
export async function getUserId(): Promise<string | null> {
  return (await getCurrentUser())?.id ?? null;
}

export async function ensureUser(id: string): Promise<void> {
  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, id)).limit(1);
  if (!existing.length) await db.insert(schema.users).values({ id, createdAt: new Date() }).onConflictDoNothing();
}
