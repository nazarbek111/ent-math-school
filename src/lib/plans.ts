/**
 * Тарифы и доступ — чистые правила без базы данных (покрыты tests/plans.test.ts).
 * Единственный источник правды для цен и состава тарифов: витрина (school-landing) берёт цены отсюда.
 *
 * Уровни доступа:
 *  - staff — куратор (подписку не требует, доступно всё);
 *  - starter / pro / vip — активная подписка (в т.ч. пробная неделя = pro);
 *  - free — нет активной подписки: тренировка до FREE_TASKS_PER_DAY задач в день, по FREE_EXAMS_PER_SUBJECT
 *    пробнику на предмет раз в FREE_EXAM_PERIOD_DAYS дней; без ИИ, куратора, домашек, эфиров, чата и рейтинга.
 * Прогресс и история ученика не зависят от тарифа: при окончании подписки они не удаляются и не скрываются.
 */

export const PLAN_IDS = ["starter", "pro", "vip"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** Что можно сделать на уровне доступа. */
export type Feature =
  /** ИИ-объяснение ошибок */
  | "ai"
  /** Пробник с таймером и прогнозом */
  | "exam"
  /** Куратор, домашки, эфиры, чат, рейтинг группы */
  | "pro";

export type Tier = "staff" | "free" | PlanId;

/** Бесплатный уровень: сколько задач в день (по Алматы). Совпадает с витриной: «Решить 10 задач бесплатно». */
export const FREE_TASKS_PER_DAY = 10;

/** Бесплатный уровень: пробников на каждый предмет за период (скользящие FREE_EXAM_PERIOD_DAYS дней). */
export const FREE_EXAMS_PER_SUBJECT = 1;
export const FREE_EXAM_PERIOD_DAYS = 30;

/** Бесплатный уровень: карточек тренажёра формул в день (по Алматы). С тарифом — без лимита. */
export const FREE_FORMULA_CARDS_PER_DAY = 10;

/** Пробная неделя при регистрации ученика: Pro на столько дней. */
export const TRIAL_DAYS = 7;
export const TRIAL_PLAN: PlanId = "pro";

/** Цены в тенге в месяц (пилотный набор). Менять только здесь. */
export const PLAN_PRICES_KZT: Record<PlanId, number> = {
  starter: 2990,
  pro: 12990,
  vip: 29990,
};

/**
 * Какие тарифы можно оплатить на сайте. VIP («Мини-группа») — услуга людей (занятия с учителем в группе),
 * её продаём только по заявке, когда есть группа и учитель. Права VIP в продукте те же, что у Pro.
 */
export const ONLINE_PAY_PLANS: readonly PlanId[] = ["starter", "pro"];
export function isOnlinePayable(plan: PlanId): boolean {
  return ONLINE_PAY_PLANS.includes(plan);
}

const FEATURES_BY_PLAN: Record<PlanId, readonly Feature[]> = {
  starter: ["ai", "exam"],
  pro: ["ai", "exam", "pro"],
  vip: ["ai", "exam", "pro"],
};

/** Строка подписки в том виде, в каком её отдаёт база. Времена — мс UTC. */
export interface SubscriptionRow {
  plan: PlanId;
  startsAt: number;
  endsAt: number;
  source: "manual" | "trial" | "payment";
}

/**
 * Действующая подписка на момент now: среди действующих — та, что выдана последней (больший startsAt).
 * Так админ может сменить тариф: новая выдача побеждает, пока не истекла.
 */
export function activeSubscription(subs: SubscriptionRow[], now: number): SubscriptionRow | null {
  let best: SubscriptionRow | null = null;
  for (const s of subs) {
    if (s.startsAt > now || s.endsAt <= now) continue;
    if (!best || s.startsAt > best.startsAt) best = s;
  }
  return best;
}

/** Уровень доступа: куратор — staff; иначе действующая подписка; иначе free. */
export function tierOf(role: string, sub: SubscriptionRow | null): Tier {
  if (role === "curator") return "staff";
  return sub ? sub.plan : "free";
}

/** Есть ли у уровня доступ к функции. */
export function can(tier: Tier, feature: Feature): boolean {
  if (tier === "staff") return true;
  if (tier === "free") return false;
  return FEATURES_BY_PLAN[tier].includes(feature);
}

/** Лимит карточек тренажёра формул в день: null — без лимита. */
export function formulaCardLimit(tier: Tier): number | null {
  return tier === "free" ? FREE_FORMULA_CARDS_PER_DAY : null;
}

/** Лимит тренировки в день: null — без лимита. */
export function dailyTaskLimit(tier: Tier): number | null {
  return tier === "free" ? FREE_TASKS_PER_DAY : null;
}

/** Начало текущего дня по Алматы (UTC+5), в мс UTC. Для лимита «в день». */
export function almatyDayStart(now: number): number {
  const ALMATY = 5 * 60 * 60 * 1000;
  const DAY = 24 * 60 * 60 * 1000;
  const local = now + ALMATY;
  return local - (((local % DAY) + DAY) % DAY) - ALMATY;
}

/**
 * Когда снова можно начать бесплатный пробник по предмету.
 * startedAts — даты начала прошлых пробников этого предмета. null — можно уже сейчас.
 */
export function freeExamAvailableAt(startedAts: number[], now: number): number | null {
  const period = FREE_EXAM_PERIOD_DAYS * 24 * 60 * 60 * 1000;
  const inWindow = startedAts.filter((t) => t > now - period).sort((a, b) => a - b);
  if (inWindow.length < FREE_EXAMS_PER_SUBJECT) return null;
  // Чтобы осталось меньше лимита, должны выпасть самые старые из лишних попыток
  return inWindow[inWindow.length - FREE_EXAMS_PER_SUBJECT] + period;
}

/**
 * Дата окончания тарифа для показа куратору: если подписки были, а действующей нет — самая поздняя дата окончания.
 * Нет подписок вообще (или есть действующая) — null.
 */
export function planEndedAt(subs: SubscriptionRow[], now: number): number | null {
  if (!subs.length || activeSubscription(subs, now)) return null;
  return Math.max(...subs.map((s) => s.endsAt));
}

/** Конец пробной недели: ровно TRIAL_DAYS суток от регистрации. */
export function trialEndsAt(startMs: number): number {
  return startMs + TRIAL_DAYS * 24 * 60 * 60 * 1000;
}

/** «2 990 ₸» — цена для показа. */
export function formatPriceKzt(amount: number): string {
  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ₸`;
}
