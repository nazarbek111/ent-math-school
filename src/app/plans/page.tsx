import Link from "next/link";
import { Header } from "@/components/header";
import { createPaymentAction } from "@/app/payment-actions";
import { formatDate, formatDateTime, t, type DictKey } from "@/lib/i18n";
import { paymentsEnabled, recentPaymentsOf } from "@/lib/payments";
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

/** Ошибки из создания заказа: ?pay=… */
const PAY_NOTES: Record<string, DictKey> = {
  disabled: "payDisabled",
  consent: "payErrConsent",
};

const PAY_STATUS_SHORT: Record<string, DictKey> = {
  awaiting_receipt: "payStatusAwaitingShort",
  on_review: "payStatusOnReviewShort",
  paid: "payStatusPaidShort",
  rejected: "payStatusRejectedShort",
  refunded: "payStatusRefundedShort",
};

function tierName(tier: Tier): DictKey {
  if (tier === "staff") return "planProName";
  if (tier === "free") return "planFreeName";
  return PLAN_NAME[tier];
}

export default async function PlansPage(props: PageProps<"/plans">) {
  const { feature, subject: subjectParam, pay } = await props.searchParams;
  const lang = await getLang();
  const me = await getCurrentUser();
  const userId = me?.registered ? me.id : null;
  const student = userId !== null && me?.role === "student";
  const tier = await getTier(userId);
  const now = Date.now();
  const subs = userId ? await subscriptionsOf(userId, 5) : [];
  const active = subs.find((s) => s.startsAt.getTime() <= now && s.endsAt.getTime() > now) ?? null;
  const reason = typeof feature === "string" ? REASONS[feature] : undefined;
  // Бесплатный пробник по предмету: если уже был в этом периоде — показываем, когда будет следующий
  const subject = typeof subjectParam === "string" ? subjectParam : PROFILE_SUBJECT;
  const exam = feature === "exam" && userId ? await examAvailability(userId, subject) : null;
  const payOn = paymentsEnabled() && student;
  const payNote = typeof pay === "string" ? PAY_NOTES[pay] : undefined;
  const payments = student ? await recentPaymentsOf(userId!, 5) : [];
  const renewing = Boolean(active);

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
        {payNote && (
          <p className="card mt-4 p-4 leading-snug" role="alert">
            {t(lang, payNote)}
          </p>
        )}

        {tier !== "staff" && (
          <section className="card mt-4 p-4">
            <p className="text-sm text-muted">{t(lang, "planCurrent")}</p>
            <p className="mt-1 font-serif text-2xl font-semibold">
              {t(lang, tier === "free" ? "planFreeName" : active?.source === "trial" ? "planTrialName" : tierName(tier))}
              {active && <span className="ml-2 text-base font-normal text-muted">{t(lang, "planUntil", { date: formatDate(active.endsAt.getTime(), lang) })}</span>}
            </p>
            {tier === "free" ? <p className="mt-2 text-ink-soft">{t(lang, "planFreeDesc", { n: FREE_TASKS_PER_DAY })}</p> : null}
            <p className="mt-2 text-sm text-muted">{t(lang, "planHistoryKept")}</p>
          </section>
        )}

        {payOn && renewing && <p className="mt-4 text-sm leading-relaxed text-muted">{t(lang, "payRenewNote")}</p>}

        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {PLAN_IDS.map((id) => (
            <li key={id} className="card p-4">
              <p className="font-serif text-xl font-semibold">{t(lang, PLAN_NAME[id])}</p>
              <p className="mt-1 font-serif text-2xl tabular-nums">{formatPriceKzt(PLAN_PRICES_KZT[id])}</p>
              {payOn ? (
                <form action={createPaymentAction} className="mt-3 space-y-3">
                  <input type="hidden" name="plan" value={id} />
                  <label className="flex items-start gap-2.5 text-sm leading-snug">
                    <input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0" />
                    <span>
                      {t(lang, "payConsent")}{" "}
                      <Link href="/terms" className="underline underline-offset-4">
                        {t(lang, "payOffer")}
                      </Link>
                    </span>
                  </label>
                  <button className="btn btn-primary w-full">{t(lang, "planPay")}</button>
                </form>
              ) : null}
              <Link href="/school#lead" className={`btn btn-quiet mt-3 w-full ${payOn ? "min-h-10 text-sm" : ""}`}>
                {t(lang, "planChoose")}
              </Link>
            </li>
          ))}
        </ul>

        {payments.length > 0 && (
          <section className="mt-6">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "payRecent")}</h2>
            <ul className="mt-3 space-y-2">
              {payments.map((p) => (
                <li key={p.id} className="card flex items-center justify-between gap-3 p-3">
                  <span className="text-sm">
                    <span className="font-semibold tabular-nums">{p.code}</span> · {t(lang, PLAN_NAME[p.plan])} · {formatPriceKzt(p.amountKzt)}
                    <span className="ml-2 text-muted">{t(lang, PAY_STATUS_SHORT[p.status] ?? "payStatusAwaitingShort")}</span>
                  </span>
                  {(p.status === "awaiting_receipt" || p.status === "on_review" || p.status === "rejected") && (
                    <Link href={`/plans/pay/${p.id}`} className="text-sm font-semibold underline underline-offset-4">
                      {t(lang, "payContinue")}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-5 text-sm leading-relaxed text-muted">{t(lang, "plansPageNote")}</p>
        {!paymentsEnabled() && student && <p className="mt-2 text-sm text-muted">{t(lang, "payOffline")}</p>}
        <p className="mt-2 text-sm">
          <Link href="/terms" className="underline underline-offset-4">
            {t(lang, "termsLink")}
          </Link>
        </p>
      </main>
    </>
  );
}
