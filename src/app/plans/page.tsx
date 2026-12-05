import Link from "next/link";
import { Header } from "@/components/header";
import { createPaymentAction } from "@/app/payment-actions";
import { formatDate, formatDateTime, t, type DictKey } from "@/lib/i18n";
import { paymentsEnabled, recentPaymentsOf } from "@/lib/payments";
import { FREE_TASKS_PER_DAY, formatPriceKzt, isOnlinePayable, type PlanId, type Tier } from "@/lib/plans";
import { planCopy } from "@/lib/plan-copy";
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
  lead_only: "payLeadOnly",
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
  const plans = planCopy(lang);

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

        {/* Тариф: что входит — и одно действие. Оплата на сайте (Kaspi) для starter/pro; VIP — только заявкой. */}
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {plans.map((p) => {
            const main = p.id === "pro";
            const canPay = payOn && isOnlinePayable(p.id);
            return (
              <li key={p.id} className={`card flex flex-col p-4 ${main ? "border-2 border-ink" : ""}`}>
                <p className="font-serif text-xl font-semibold">{p.name}</p>
                <p className="mt-0.5 text-sm text-muted">{p.who}</p>
                <p className="mt-2 font-serif text-2xl tabular-nums">
                  {p.price}
                  <span className="ml-1.5 font-sans text-sm text-muted">{t(lang, "perMonth")}</span>
                </p>
                <ul className="mt-3 flex-1 space-y-1.5 text-sm">
                  {p.items.map((it) => (
                    <li key={it} className="flex gap-2 leading-snug">
                      <span className="text-good" aria-hidden>
                        ✓
                      </span>
                      {it}
                    </li>
                  ))}
                </ul>
                {p.leadOnly && <p className="mt-3 text-sm leading-snug text-muted">{p.leadOnly}</p>}
                {canPay ? (
                  <form action={createPaymentAction} className="mt-4 space-y-3">
                    <input type="hidden" name="plan" value={p.id} />
                    <label className="flex items-start gap-2.5 text-sm leading-snug">
                      <input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0" />
                      <span>
                        {t(lang, "payConsent")}{" "}
                        <Link href="/terms" className="underline underline-offset-4">
                          {t(lang, "payOffer")}
                        </Link>
                      </span>
                    </label>
                    <button className={`btn w-full ${main ? "btn-primary" : "btn-quiet"}`}>{t(lang, "planPay")}</button>
                  </form>
                ) : (
                  <Link href={`/school?plan=${p.id}#lead`} className={`btn mt-4 w-full ${main && !payOn ? "btn-primary" : "btn-quiet"}`}>
                    {t(lang, "planChoose")}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
        {payOn && (
          <p className="mt-3 text-sm text-muted">
            {t(lang, "plansQuestions")}{" "}
            <Link href="/school#lead" className="font-semibold text-ink underline underline-offset-4">
              {t(lang, "planChoose")}
            </Link>
          </p>
        )}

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

        {!payOn && <p className="mt-5 text-sm leading-relaxed text-muted">{t(lang, "plansPageNote")}</p>}
        <p className="mt-2 text-sm">
          <Link href="/terms" className="underline underline-offset-4">
            {t(lang, "termsLink")}
          </Link>
        </p>
      </main>
    </>
  );
}
