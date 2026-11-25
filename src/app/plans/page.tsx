import Link from "next/link";
import { Header } from "@/components/header";
import { formatDate, formatDateTime, t, type DictKey } from "@/lib/i18n";
import { FREE_TASKS_PER_DAY, PLAN_IDS, PLAN_PRICES_KZT, formatPriceKzt, type PlanId, type Tier } from "@/lib/plans";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { examAvailability, getTier, subscriptionsOf } from "@/lib/subscriptions";
import { PROFILE_SUBJECT } from "@/lib/practice";

/** Почему человека сюда отправили: с какой кнопки или действия */
const REASONS: Record<string, DictKey> = {
  exam: "planReqExam",
  pro: "planReqPro",
  limit: "planReqLimit",
  ai: "planReqAi",
};

const PLAN_NAME: Record<PlanId, DictKey> = {
  starter: "planStarterName",
  pro: "planProName",
  vip: "planVipName",
};

function tierName(tier: Tier): DictKey {
  if (tier === "staff") return "planProName";
  if (tier === "free") return "planFreeName";
  return PLAN_NAME[tier];
}

export default async function PlansPage(props: PageProps<"/plans">) {
  const { feature, subject: subjectParam } = await props.searchParams;
  const lang = await getLang();
  const me = await getCurrentUser();
  const userId = me?.registered ? me.id : null;
  const tier = await getTier(userId);
  const now = Date.now();
  const subs = userId ? await subscriptionsOf(userId, 5) : [];
  const active = subs.find((s) => s.startsAt.getTime() <= now && s.endsAt.getTime() > now) ?? null;
  const reason = typeof feature === "string" ? REASONS[feature] : undefined;
  // Бесплатный пробник по предмету: если уже был в этом периоде — показываем, когда будет следующий
  const subject = typeof subjectParam === "string" ? subjectParam : PROFILE_SUBJECT;
  const exam = feature === "exam" && userId ? await examAvailability(userId, subject) : null;

  return (
    <>
      <Header lang={lang} path="/plans" />
      <main className="mx-auto max-w-3xl px-4 pb-10">
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{t(lang, "plansPageTitle")}</h1>

        {exam && !exam.allowed && exam.nextAt ? (
          <p className="card mt-4 p-4 leading-snug" role="status">
            {t(lang, "planExamNext", { date: formatDateTime(exam.nextAt, lang) })}
          </p>
        ) : (
          reason && (
            <p className="card mt-4 p-4 leading-snug" role="status">
              {t(lang, reason)}
            </p>
          )
        )}

        {tier !== "staff" && (
        <section className="card mt-4 p-4">
          <p className="text-sm text-muted">{t(lang, "planCurrent")}</p>
          <p className="mt-1 font-serif text-2xl font-semibold">
            {t(lang, tier === "free" ? "planFreeName" : active?.source === "trial" ? "planTrialName" : tierName(tier))}
            {active && <span className="ml-2 text-base font-normal text-muted">{t(lang, "planUntil", { date: formatDate(active.endsAt.getTime(), lang) })}</span>}
          </p>
          {tier === "free" ? (
            <p className="mt-2 text-ink-soft">{t(lang, "planFreeDesc", { n: FREE_TASKS_PER_DAY })}</p>
          ) : null}
          <p className="mt-2 text-sm text-muted">{t(lang, "planHistoryKept")}</p>
        </section>
        )}

        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {PLAN_IDS.map((id) => (
            <li key={id} className="card p-4">
              <p className="font-serif text-xl font-semibold">{t(lang, PLAN_NAME[id])}</p>
              <p className="mt-1 font-serif text-2xl tabular-nums">{formatPriceKzt(PLAN_PRICES_KZT[id])}</p>
              <Link href="/school#lead" className="btn btn-quiet mt-3 w-full">
                {t(lang, "planChoose")}
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-5 text-sm leading-relaxed text-muted">{t(lang, "plansPageNote")}</p>
      </main>
    </>
  );
}
