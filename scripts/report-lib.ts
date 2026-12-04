/**
 * Отчёт по пилоту: воронка, удержание D1/D7 по Алматы, медианы на ученика, топ экранов.
 * Перенесено из старого репозитория под SQLite. Только чтение таблицы events.
 */
import type { Client } from "@libsql/client";

export const DAY_MS = 24 * 60 * 60 * 1000;
/** Алматы — UTC+5, без перехода на летнее время */
export const ALMATY_MS = 5 * 60 * 60 * 1000;
/** Пауза между действиями дольше 5 минут — ученик отвлёкся, это время не считаем */
export const IDLE_SECONDS = 5 * 60;

/** Календарный день по Алматы (число дней с эпохи, в местном времени). */
export const localDay = (ms: number): number => Math.floor((ms + ALMATY_MS) / DAY_MS);

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export interface Share {
  base: number;
  count: number;
}

export interface PilotReport {
  days: number;
  to: number;
  signups: { role: string; count: number }[];
  funnel: { signedUp: number; answered: number; examStarted: number };
  retention: { d1: Share; d7: Share };
  perStudent: { students: number; medianActiveDays: number | null; medianTasks: number | null; medianMinutesPerDay: number | null };
  topPages: { path: string; views: number; users: number }[];
  /** Тренажёр формул, мини-тест и пятиминутка: считаются по всем пользователям за период */
  features: FeatureStats;
}

export interface FeatureStats {
  formulaCards: { reviews: number; users: number; known: Share };
  quizzes: { kind: "formula" | "sprint"; started: number; answered: number; correct: number }[];
  /** План до ЕНТ: событие и число людей. Родитель — по числу привязок (без данных о нём). */
  plan: { diagnosticDone: { events: number; users: number }; planDayDone: { events: number; users: number }; parentLinked: { events: number; users: number } };
}

type Row = Record<string, unknown>;

/** Шаги удержания: день регистрации d0 и d0+N (по Алматы) считаем только тогда, когда день уже наступил. */
export function retentionShare(cohort: { userId: string; signedAt: number }[], sessions: Map<string, Set<number>>, today: number, offset: number): Share {
  let base = 0;
  let count = 0;
  for (const c of cohort) {
    const target = localDay(c.signedAt) + offset;
    if (target > today) continue;
    base += 1;
    if (sessions.get(c.userId)?.has(target)) count += 1;
  }
  return { base, count };
}

/** Медиана минут в активный день: сумма пауз не длиннее IDLE_SECONDS между действиями одного дня. */
export function minutesPerDay(events: { userId: string; at: number }[]): number[] {
  const byUserDay = new Map<string, number[]>();
  for (const e of events) {
    const key = `${e.userId}:${localDay(e.at)}`;
    byUserDay.set(key, [...(byUserDay.get(key) ?? []), e.at]);
  }
  return [...byUserDay.values()].map((times) => {
    const sorted = times.sort((a, b) => a - b);
    let seconds = 0;
    for (let i = 1; i < sorted.length; i++) {
      const gap = (sorted[i]! - sorted[i - 1]!) / 1000;
      if (gap <= IDLE_SECONDS) seconds += gap;
    }
    return seconds / 60;
  });
}

const placeholders = (n: number) => Array.from({ length: n }, () => "?").join(",");

export async function buildReport(client: Client, days: number, now = Date.now()): Promise<PilotReport> {
  const from = now - days * DAY_MS;
  const period = [from, now];

  const signupRows = (await client.execute({
    sql: `SELECT json_extract(props, '$.role') AS role, count(*) AS n FROM events
          WHERE name = 'signup' AND created_at > ? AND created_at <= ? GROUP BY role ORDER BY role`,
    args: period,
  })).rows as Row[];
  const signups = signupRows.map((r) => ({ role: String(r.role), count: Number(r.n) }));

  const cohortRows = (await client.execute({
    sql: `SELECT user_id, min(created_at) AS signed FROM events
          WHERE name = 'signup' AND json_extract(props, '$.role') = 'student' AND created_at > ? AND created_at <= ?
          GROUP BY user_id`,
    args: period,
  })).rows as Row[];
  const cohort = cohortRows.map((r) => ({ userId: String(r.user_id), signedAt: Number(r.signed) }));
  const ids = cohort.map((c) => c.userId);

  const empty: PilotReport = {
    days,
    to: now,
    signups,
    funnel: { signedUp: 0, answered: 0, examStarted: 0 },
    retention: { d1: { base: 0, count: 0 }, d7: { base: 0, count: 0 } },
    perStudent: { students: 0, medianActiveDays: null, medianTasks: null, medianMinutesPerDay: null },
    topPages: await topPages(client, period),
    features: await featureStats(client, period),
  };
  if (!ids.length) return empty;

  // События учеников из когорты, до конца периода
  const evRows = (await client.execute({
    sql: `SELECT user_id, name, created_at FROM events
          WHERE user_id IN (${placeholders(ids.length)}) AND created_at <= ?
            AND name IN ('session_start', 'page_view', 'task_answered', 'exam_started')`,
    args: [...ids, now],
  })).rows as Row[];

  const answered = new Set<string>();
  const examStarted = new Set<string>();
  const sessions = new Map<string, Set<number>>();
  const sessionDays = new Map<string, Set<number>>();
  const tasks = new Map<string, number>();
  const timeline: { userId: string; at: number }[] = [];
  for (const r of evRows) {
    const userId = String(r.user_id);
    const name = String(r.name);
    const at = Number(r.created_at);
    if (name === "task_answered") {
      answered.add(userId);
      tasks.set(userId, (tasks.get(userId) ?? 0) + 1);
    } else if (name === "exam_started") examStarted.add(userId);
    if (name === "session_start") {
      const day = localDay(at);
      if (!sessions.has(userId)) sessions.set(userId, new Set());
      sessions.get(userId)!.add(day);
      if (!sessionDays.has(userId)) sessionDays.set(userId, new Set());
      sessionDays.get(userId)!.add(day);
    }
    if (name !== "exam_started") timeline.push({ userId, at });
  }

  const today = localDay(now);
  const d1 = retentionShare(cohort, sessions, today, 1);
  const d7 = retentionShare(cohort, sessions, today, 7);
  const activeDays = ids.map((id) => sessionDays.get(id)?.size ?? 0);
  const taskCounts = ids.map((id) => tasks.get(id) ?? 0);

  return {
    ...empty,
    funnel: { signedUp: ids.length, answered: answered.size, examStarted: examStarted.size },
    retention: { d1, d7 },
    perStudent: {
      students: ids.length,
      medianActiveDays: median(activeDays),
      medianTasks: median(taskCounts),
      medianMinutesPerDay: median(minutesPerDay(timeline)),
    },
  };
}

/** Тренажёр формул (formula_reviewed) и мини-тест / пятиминутка (quiz_started, quiz_answered). Только счётчики. */
async function featureStats(client: Client, period: number[]): Promise<FeatureStats> {
  const [card] = (await client.execute({
    sql: `SELECT count(*) AS n, count(DISTINCT user_id) AS u, sum(json_extract(props, '$.known') = 1) AS k FROM events
          WHERE name = 'formula_reviewed' AND created_at > ? AND created_at <= ?`,
    args: period,
  })).rows as Row[];
  const started = (await client.execute({
    sql: `SELECT json_extract(props, '$.kind') AS kind, count(*) AS n FROM events
          WHERE name = 'quiz_started' AND created_at > ? AND created_at <= ? GROUP BY kind`,
    args: period,
  })).rows as Row[];
  const answered = (await client.execute({
    sql: `SELECT json_extract(props, '$.kind') AS kind, count(*) AS n, sum(json_extract(props, '$.correct') = 1) AS c FROM events
          WHERE name = 'quiz_answered' AND created_at > ? AND created_at <= ? GROUP BY kind`,
    args: period,
  })).rows as Row[];
  const kinds = ["formula", "sprint"] as const;
  const planRows = (await client.execute({
    sql: `SELECT name, count(*) AS n, count(DISTINCT user_id) AS u FROM events
          WHERE name IN ('diagnostic_done', 'plan_day_done', 'parent_linked') AND created_at > ? AND created_at <= ? GROUP BY name`,
    args: period,
  })).rows as Row[];
  const planOf = (name: string) => {
    const r = planRows.find((x) => x.name === name);
    return { events: Number(r?.n ?? 0), users: Number(r?.u ?? 0) };
  };
  return {
    plan: {
      diagnosticDone: planOf("diagnostic_done"),
      planDayDone: planOf("plan_day_done"),
      parentLinked: planOf("parent_linked"),
    },
    formulaCards: {
      reviews: Number(card?.n ?? 0),
      users: Number(card?.u ?? 0),
      known: { base: Number(card?.n ?? 0), count: Number(card?.k ?? 0) },
    },
    quizzes: kinds.map((kind) => {
      const st = started.find((r) => r.kind === kind);
      const an = answered.find((r) => r.kind === kind);
      return { kind, started: Number(st?.n ?? 0), answered: Number(an?.n ?? 0), correct: Number(an?.c ?? 0) };
    }),
  };
}

async function topPages(client: Client, period: number[]) {
  const rows = (await client.execute({
    sql: `SELECT json_extract(props, '$.path') AS path, count(*) AS views, count(DISTINCT user_id) AS users FROM events
          WHERE name = 'page_view' AND created_at > ? AND created_at <= ?
          GROUP BY path ORDER BY views DESC, path LIMIT 10`,
    args: period,
  })).rows as Row[];
  return rows.map((r) => ({ path: String(r.path), views: Number(r.views), users: Number(r.users) }));
}

export function shareText(count: number, base: number): string {
  return base === 0 ? "—" : `${count} из ${base} (${Math.round((count / base) * 100)}%)`;
}

const numberText = (v: number | null) => (v === null ? "—" : String(Math.round(v * 10) / 10).replace(".", ","));

/** Текст отчёта для консоли. */
export function formatReport(r: PilotReport): string {
  const date = new Date(r.to + ALMATY_MS).toISOString().replace("T", " ").slice(0, 16);
  const table = (title: string, headers: string[], rows: (string | number)[][]) => {
    const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((row) => String(row[i]).length)));
    const line = (cells: (string | number)[]) => cells.map((c, i) => (typeof c === "number" ? String(c).padStart(widths[i]!) : String(c).padEnd(widths[i]!))).join("  ").trimEnd();
    return [title, line(headers), widths.map((w) => "-".repeat(w)).join("  "), ...(rows.length ? rows.map(line) : ["(нет данных)"])].join("\n");
  };
  return [
    `Отчёт по пилоту: последние ${r.days} дн. (на ${date} по Алматы)`,
    "",
    table("Регистрации по ролям", ["Роль", "Человек"], r.signups.map((s) => [s.role === "student" ? "ученик" : s.role === "curator" ? "куратор" : s.role, s.count])),
    "",
    table("Воронка учеников, зарегистрированных за период", ["Шаг", "Учеников", "Доля"], [
      ["Зарегистрировались", r.funnel.signedUp, shareText(r.funnel.signedUp, r.funnel.signedUp)],
      ["Решили первую задачу", r.funnel.answered, shareText(r.funnel.answered, r.funnel.signedUp)],
      ["Начали пробник", r.funnel.examStarted, shareText(r.funnel.examStarted, r.funnel.signedUp)],
    ]),
    "",
    table("Удержание (заходили ровно через N дней после регистрации)", ["День", "Вернулись"], [
      ["D1", shareText(r.retention.d1.count, r.retention.d1.base)],
      ["D7", shareText(r.retention.d7.count, r.retention.d7.base)],
    ]),
    "Считаются только ученики, у которых этот день уже наступил. Дни — по Алматы.",
    "",
    table(`На ученика (медиана, учеников: ${r.perStudent.students})`, ["Показатель", "Медиана"], [
      ["Активных дней", numberText(r.perStudent.medianActiveDays)],
      ["Задач с ответом", numberText(r.perStudent.medianTasks)],
      ["Минут в активный день (оценка)", numberText(r.perStudent.medianMinutesPerDay)],
    ]),
    "Минуты — оценка: сумма пауз между действиями за день, паузы длиннее 5 минут не считаются.",
    "",
    table("Топ-10 экранов", ["Экран", "Просмотров", "Пользователей"], r.topPages.map((p) => [p.path, p.views, p.users])),
    "",
    table("Новые функции (только счётчики)", ["Показатель", "Значение"], [
      ["Карточек тренажёра формул", `${r.features.formulaCards.reviews} (людей: ${r.features.formulaCards.users})`],
      ["Из них «знаю»", shareText(r.features.formulaCards.known.count, r.features.formulaCards.known.base)],
      ...r.features.quizzes.map((q) => [
        q.kind === "formula" ? "Мини-тест формул: начато" : "Пятиминутка: начато",
        `${q.started} (ответов ${q.answered}, верных ${shareText(q.correct, q.answered)})`,
      ]),
    ]),
    "",
    table("План до ЕНТ (только счётчики)", ["Показатель", "Событий", "Людей"], [
      ["Диагностика пройдена", r.features.plan.diagnosticDone.events, r.features.plan.diagnosticDone.users],
      ["Задание дня выполнено", r.features.plan.planDayDone.events, r.features.plan.planDayDone.users],
      ["Родитель подключён", r.features.plan.parentLinked.events, r.features.plan.parentLinked.users],
    ]),
  ].join("\n");
}
