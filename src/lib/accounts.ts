import "server-only";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { AuthTokenKind } from "@/lib/db/schema";
import { hashToken, INVITE_TTL_MS, newInviteCode, newToken, normalizeInviteCode, RESET_TTL_MS, VERIFY_TTL_MS } from "@/lib/secrets";

const { users, sessions, invites, authTokens } = schema;

// ---------- инвайты кураторов ----------

/** Создаёт инвайт. Возвращает код — его показывают админу один раз, в базе только хэш. */
export async function createInvite(): Promise<{ code: string; expiresAt: Date }> {
  const code = newInviteCode();
  const now = Date.now();
  const expiresAt = new Date(now + INVITE_TTL_MS);
  await db.insert(invites).values({ codeHash: hashToken(normalizeInviteCode(code)), createdAt: new Date(now), expiresAt });
  return { code, expiresAt };
}

/**
 * Атомарно «гасит» инвайт для регистрации куратора.
 * Повторное использование и просроченный код — false.
 */
export async function consumeInvite(rawCode: string, userId: string): Promise<boolean> {
  const now = Date.now();
  const rows = await db
    .update(invites)
    .set({ usedAt: new Date(now), usedByUserId: userId })
    .where(and(eq(invites.codeHash, hashToken(normalizeInviteCode(rawCode))), isNull(invites.usedAt), gt(invites.expiresAt, new Date(now))))
    .returning({ h: invites.codeHash });
  return rows.length > 0;
}

/** Откат, если регистрация не удалась после того, как инвайт уже «погашен». */
export async function releaseInvite(userId: string): Promise<void> {
  await db.update(invites).set({ usedAt: null, usedByUserId: null }).where(eq(invites.usedByUserId, userId));
}

export async function listInvites(limit = 15) {
  const rows = await db.select().from(invites).orderBy(desc(invites.createdAt)).limit(limit);
  const now = Date.now();
  return rows.map((r) => ({
    id: r.codeHash.slice(0, 8),
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
    usedAt: r.usedAt,
    status: r.usedAt ? ("used" as const) : r.expiresAt.getTime() > now ? ("active" as const) : ("expired" as const),
  }));
}

// ---------- одноразовые ссылки (сброс пароля, подтверждение email) ----------

/** Выпускает одноразовый токен. Возвращает сам токен — он попадает только в ссылку. */
export async function issueAuthToken(userId: string, kind: AuthTokenKind): Promise<string> {
  const token = newToken();
  const now = Date.now();
  const ttl = kind === "reset" ? RESET_TTL_MS : VERIFY_TTL_MS;
  await db.insert(authTokens).values({
    tokenHash: hashToken(token),
    userId,
    kind,
    createdAt: new Date(now),
    expiresAt: new Date(now + ttl),
  });
  return token;
}

/**
 * Атомарно погашает токен нужного вида и возвращает id пользователя.
 * Второй раз, истёкший или чужой по виду токен — null.
 */
export async function consumeAuthToken(token: string, kind: AuthTokenKind): Promise<string | null> {
  const now = Date.now();
  const rows = await db
    .update(authTokens)
    .set({ usedAt: new Date(now) })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.kind, kind),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date(now)),
      ),
    )
    .returning({ userId: authTokens.userId });
  return rows[0]?.userId ?? null;
}

// ---------- сессии ----------

/** Завершает все сессии пользователя (выход на всех устройствах, сброс пароля). */
export async function revokeAllSessions(userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

// ---------- кураторы: список и отключение ----------

export async function listCurators() {
  const curators = await db
    .select({ id: users.id, name: users.name, email: users.email, createdAt: users.createdAt, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.role, "curator"))
    .orderBy(desc(users.createdAt));
  if (!curators.length) return [];
  const linked = await db
    .select({ curatorId: users.curatorId })
    .from(users)
    .where(inArray(users.curatorId, curators.map((c) => c.id)));
  const counts = new Map<string, number>();
  for (const l of linked) if (l.curatorId) counts.set(l.curatorId, (counts.get(l.curatorId) ?? 0) + 1);
  return curators.map((c) => ({ ...c, students: counts.get(c.id) ?? 0 }));
}

/**
 * Отключает куратора: вход закрыт, код куратора перестаёт работать,
 * ученики отвязываются, сессии завершаются. Данные (домашки, эфиры, сообщения) сохраняются.
 */
export async function disableCurator(curatorId: string): Promise<boolean> {
  const [c] = await db
    .select({ id: users.id, role: users.role, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, curatorId))
    .limit(1);
  if (!c || c.role !== "curator") return false;
  if (c.disabledAt) return true;
  await db.update(users).set({ disabledAt: new Date(), curatorCode: null }).where(eq(users.id, curatorId));
  await db.update(users).set({ curatorId: null }).where(eq(users.curatorId, curatorId));
  await revokeAllSessions(curatorId);
  return true;
}
