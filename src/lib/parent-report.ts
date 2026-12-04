import "server-only";
import { and, eq, gte, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { track } from "@/lib/analytics";
import { t, plural, P_DAYS, P_POINTS, type Lang } from "@/lib/i18n";
import { forecastAt } from "@/lib/forecast";
import { examConfig } from "@/lib/ent-exam-spec";
import { almatyDateKey, isSunday, weekStartKey } from "@/lib/plan-rules";
import { planState } from "@/lib/study-plan";
import { PROFILE_SUBJECT } from "@/lib/practice";
import { hashToken, newToken, TELEGRAM_CODE_TTL_MS } from "@/lib/secrets";

const { parentCodes, parentLinks, planDays, answers, users } = schema;

/**
 * Отчёт родителю в Telegram. Ученик сам выдаёт код после галочки согласия; родитель вводит его в боте.
 * В отчёте: дни занятий, сколько задач решено, прогноз и динамика, что подтянуть. Без текстов ответов,
 * без переписки с куратором и без имени.
 */

/** Код для родителя: в базе только хеш, одноразовый, действует TELEGRAM_CODE_TTL_MS. Прежние неиспользованные коды ученика гасим. */
export async function createParentCode(studentId: string, lang: Lang, now = Date.now()): Promise<string> {
  await db.delete(parentCodes).where(and(eq(parentCodes.studentId, studentId), isNull(parentCodes.usedAt)));
  const code = newToken();
  await db.insert(parentCodes).values({
    codeHash: hashToken(code),
    studentId,
    lang,
    consentAt: new Date(now),
    expiresAt: new Date(now + TELEGRAM_CODE_TTL_MS),
  });
  return code;
}

/**
 * Погасить код родителя из /start. Возвращает язык и ученика, если код годен. Чат родителя привязан к одному ученику:
 * прежняя привязка этого чата заменяется. Код работает один раз.
 */
export async function consumeParentCode(code: string, chatId: string, now = Date.now()): Promise<{ lang: Lang; studentId: string } | null> {
  const hash = hashToken(code);
  const [row] = await db
    .select()
    .from(parentCodes)
    .where(and(eq(parentCodes.codeHash, hash), isNull(parentCodes.usedAt), sql`${parentCodes.expiresAt} > ${now}`))
    .limit(1);
  if (!row) return null;
  const claimed = await db
    .update(parentCodes)
    .set({ usedAt: new Date(now) })
    .where(and(eq(parentCodes.codeHash, hash), isNull(parentCodes.usedAt)))
    .returning({ h: parentCodes.codeHash });
  if (!claimed.length) return null;

  const [u] = await db.select({ role: users.role, disabledAt: users.disabledAt }).from(users).where(eq(users.id, row.studentId)).limit(1);
  if (!u || u.role !== "student" || u.disabledAt) return null;

  await db.delete(parentLinks).where(eq(parentLinks.chatId, chatId));
  await db.insert(parentLinks).values({ chatId, studentId: row.studentId, lang: row.lang, consentAt: row.consentAt, linkedAt: new Date(now) });
  await track(row.studentId, "parent_linked");
  return { lang: row.lang, studentId: row.studentId };
}

/** Имя cookie, где лежит только что выданный код родителя (httpOnly, в URL код не попадает). */
export const PARENT_CODE_COOKIE = "pcode";

/** Код ещё можно использовать: не погашен и не истёк. Нужно, чтобы не показывать мёртвую ссылку. */
export async function isParentCodeActive(code: string, now = Date.now()): Promise<boolean> {
  const [row] = await db
    .select({ h: parentCodes.codeHash })
    .from(parentCodes)
    .where(and(eq(parentCodes.codeHash, hashToken(code)), isNull(parentCodes.usedAt), sql`${parentCodes.expiresAt} > ${now}`))
    .limit(1);
  return Boolean(row);
}

/** Сколько родителей подключено к ученику (для карточки в профиле). */
export async function parentCount(studentId: string): Promise<number> {
  const [r] = await db.select({ n: sql<number>`count(*)` }).from(parentLinks).where(eq(parentLinks.studentId, studentId));
  return Number(r?.n ?? 0);
}

/** Отключить всех родителей ученика (со стороны сайта). */
export async function unlinkParents(studentId: string): Promise<void> {
  await db.delete(parentLinks).where(eq(parentLinks.studentId, studentId));
}

/** Чат родителя отключился (/stop или бот заблокирован). */
export async function removeParentChat(chatId: string): Promise<void> {
  await db.delete(parentLinks).where(eq(parentLinks.chatId, chatId));
}

/** Ссылки, по которым отчёт за текущую неделю ещё не ушёл (воскресенье по Алматы). */
export async function dueParentLinks(todayKey: string) {
  return db
    .select()
    .from(parentLinks)
    .where(or(isNull(parentLinks.lastReportDay), sql`${parentLinks.lastReportDay} <> ${todayKey}`));
}

export async function markParentReported(chatId: string, todayKey: string): Promise<void> {
  await db.update(parentLinks).set({ lastReportDay: todayKey }).where(eq(parentLinks.chatId, chatId));
}

/**
 * Сводка за неделю (понедельник — воскресенье, по Алматы). Поля — только агрегаты:
 * дни занятий, число решённых заданий, прогноз по профилю сейчас и на начало недели, цель, слабые темы.
 */
export async function buildWeeklyReport(studentId: string, lang: Lang, now = Date.now()) {
  const today = almatyDateKey(now);
  const monday = weekStartKey(today);
  const mondayMs = Date.parse(`${monday}T00:00:00+05:00`);

  const doneDays = await db
    .select({ day: planDays.day })
    .from(planDays)
    .where(and(eq(planDays.userId, studentId), gte(planDays.day, monday), isNotNull(planDays.completedAt)));
  const daysDone = new Set(doneDays.map((d) => d.day)).size;

  const [tasks] = await db
    .select({ n: sql<number>`count(*)` })
    .from(answers)
    .where(and(eq(answers.userId, studentId), gte(answers.answeredAt, new Date(mondayMs))));

  const max = examConfig(PROFILE_SUBJECT).max;
  const nowForecast = await forecastAt(studentId, PROFILE_SUBJECT, max);
  const startForecast = await forecastAt(studentId, PROFILE_SUBJECT, max, mondayMs);
  const plan = await planState(studentId, PROFILE_SUBJECT, now);
  const weak = plan.weak.slice(0, 3).map((w) => (lang === "kz" ? w.nameKz : w.nameRu));

  return {
    monday,
    daysDone,
    tasks: Number(tasks?.n ?? 0),
    forecast: nowForecast.ready ? nowForecast.score : null,
    forecastStart: startForecast.ready ? startForecast.score : null,
    max,
    targetScore: plan.targetScore,
    daysLeft: plan.daysLeft,
    weak,
  };
}

/** Текст отчёта на языке родителя. Нет ни имени ученика, ни текстов ответов. */
export function formatWeeklyReport(r: Awaited<ReturnType<typeof buildWeeklyReport>>, lang: Lang): string {
  const lines: string[] = [];
  lines.push(t(lang, "rptTitle"));
  lines.push(t(lang, "rptDays", { done: r.daysDone, total: 7 }));
  lines.push(t(lang, "rptTasks", { n: r.tasks }));
  if (r.forecast !== null) {
    const start = r.forecastStart !== null ? t(lang, "rptForecastWas", { score: r.forecastStart }) : t(lang, "rptForecastNoStart");
    lines.push(t(lang, "rptForecast", { score: r.forecast, max: r.max }) + " " + start);
  } else {
    lines.push(t(lang, "rptForecastNone"));
  }
  if (r.daysLeft !== null && r.targetScore !== null) {
    lines.push(
      t(lang, "rptTarget", {
        target: r.targetScore,
        points: plural(lang, r.targetScore, P_POINTS),
        days: r.daysLeft,
        dayWord: plural(lang, r.daysLeft, P_DAYS),
      }),
    );
  }
  lines.push(r.weak.length ? t(lang, "rptWeak", { topics: r.weak.join("; ") }) : t(lang, "rptWeakNone"));
  lines.push("");
  lines.push(t(lang, "rptFooter"));
  return lines.join("\n");
}

/** Воскресенье по Алматы — день отчёта. */
export function isReportDay(now = Date.now()): boolean {
  return isSunday(almatyDateKey(now));
}

