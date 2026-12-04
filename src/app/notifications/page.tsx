import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { formatDate, formatDateTime, t, type DictKey } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { listNotifications, markRemindersRead } from "@/lib/school";
import { markPaymentDecisionsSeen } from "@/lib/payments";

const PLAN_NAME_KEY: Record<"starter" | "pro" | "vip", DictKey> = { starter: "planStarterName", pro: "planProName", vip: "planVipName" };

/** Центр уведомлений: сообщения куратора, новые домашки, напоминания (дедлайн завтра, эфир через час). */
export default async function NotificationsPage() {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login");
  const items = await listNotifications(me, lang);
  // Напоминания показаны — дальше они просто лежат в списке, точку в меню они больше не зажигают
  if (me.role === "student") {
    await markRemindersRead(me.id);
    await markPaymentDecisionsSeen(me.id);
  }

  return (
    <>
      <Header lang={lang} back="/" path="/notifications" title={t(lang, "navHome")} />
      <main className="mx-auto max-w-xl px-4">
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{t(lang, "notifTitle")}</h1>
        {items.length === 0 ? (
          <p className="mt-4 text-ink-soft">{t(lang, "notifEmpty")}</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {items.map((n) => {
              if (n.kind === "messages")
                return (
                  <li key="messages">
                    <Link href={n.href} className="card flex items-center justify-between gap-3 p-4 hover:border-ink-soft">
                      <span className="font-semibold">{t(lang, "notifMessages", { n: n.count })}</span>
                      <span aria-hidden>›</span>
                    </Link>
                  </li>
                );
              if (n.kind === "payment") {
                const text =
                  n.status === "paid"
                    ? t(lang, "notifPaymentPaid", { plan: t(lang, PLAN_NAME_KEY[n.plan]), date: n.endsAt ? formatDate(n.endsAt, lang) : "" })
                    : n.status === "rejected"
                      ? t(lang, "notifPaymentRejected", { reason: n.reason ?? "" })
                      : t(lang, "notifPaymentRefunded");
                return (
                  <li key={`pay-${n.paymentId}`}>
                    <Link href="/plans" className="card flex items-center justify-between gap-3 p-4 hover:border-ink-soft">
                      <span className="font-semibold">{text}</span>
                      <span aria-hidden>›</span>
                    </Link>
                  </li>
                );
              }
              if (n.kind === "homework")
                return (
                  <li key={`hw-${n.homeworkId}`}>
                    <Link href="/" className="card flex items-center justify-between gap-3 p-4 hover:border-ink-soft">
                      <span className="font-semibold">{t(lang, "notifHwNew", { title: n.title ?? t(lang, "hwMixed") })}</span>
                      <span className="text-sm text-muted">{t(lang, "hwDueOn", { date: formatDate(n.dueAt, lang) })}</span>
                    </Link>
                  </li>
                );
              const title = n.title ?? t(lang, "hwMixed");
              const text =
                n.reminderKind === "homework_24h"
                  ? t(lang, "notifHwSoon", { title, date: formatDate(n.eventAt, lang) })
                  : t(lang, "notifLive", { title, date: formatDateTime(n.eventAt, lang) });
              const cls = "card flex items-center justify-between gap-3 p-4 hover:border-ink-soft";
              return (
                <li key={n.reminderId}>
                  {n.url ? (
                    <a href={n.url} target="_blank" rel="noopener noreferrer" className={cls}>
                      <span className="font-semibold">{text}</span>
                      <span className="text-sm font-semibold whitespace-nowrap underline underline-offset-4">{t(lang, "liveJoin")}</span>
                    </a>
                  ) : (
                    <Link href="/" className={cls}>
                      <span className="font-semibold">{text}</span>
                      <span aria-hidden>›</span>
                    </Link>
                  )}
                  {n.unread && <span className="sr-only">{t(lang, "chatMsgUnread")}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
