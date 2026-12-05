import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminLogin, adminResolveReport } from "@/app/actions";
import { approvePaymentAction, disableCuratorAction, grantPlanAction, refundPaymentAction, rejectPaymentAction } from "@/app/admin-actions";
import { listPaymentsForAdmin } from "@/lib/payments";
import { daysSincePayment, REFUND_OFFER_DAYS } from "@/lib/payment-rules";
import { formatPriceKzt } from "@/lib/plans";
import { InviteForm, ResetForm } from "@/components/admin-forms";
import { listCurators, listInvites } from "@/lib/accounts";
import { ADMIN_TOKEN_MIN } from "@/lib/env";
import { contentHealth, listOpenReports } from "@/lib/reports";
import { adminHandleLead } from "@/app/school-actions";
import { listLeads } from "@/lib/school";
import { formatDateTime, P_DAYS, plural, t } from "@/lib/i18n";
import { examCompositionReport } from "@/lib/practice";
import { isAdmin } from "@/lib/request-context";
import { endingSoon } from "@/lib/subscriptions";
import { PLAN_IDS } from "@/lib/plans";
import { RichText } from "@/components/rich-text";
import { mathToHtml } from "@/lib/math";

export const metadata: Metadata = { robots: { index: false } };

const REASON: Record<string, string> = {
  wrong_answer: "Неверный ответ",
  outdated: "Устарело",
  unclear: "Непонятно",
  translation: "Перевод",
  other: "Другое",
};

/** Админка только на русском — она для автора контента, не для учеников. */
const LEAD_GRADE: Record<string, string> = { "9": "9 класс", "10": "10 класс", "11": "11 класс", graduate: "выпускник" };
const LEAD_PLAN: Record<string, string> = { starter: "Самостоятельно", pro: "С куратором", vip: "Мини-группа", unsure: "не выбран" };
const PLAN_LABEL: Record<string, string> = { starter: "Самостоятельно", pro: "С куратором", vip: "Мини-группа" };

export default async function AdminPage(props: PageProps<"/admin">) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < ADMIN_TOKEN_MIN) notFound();
  const { error, plan: planMsg, pay: payMsg } = await props.searchParams;

  if (!(await isAdmin())) {
    return (
      <main className="mx-auto max-w-sm px-4 pt-16">
        <h1 className="font-serif text-2xl font-bold tracking-tight">Вход в админку</h1>
        <form action={adminLogin} className="mt-4 space-y-3">
          <input
            name="token"
            type="password"
            autoComplete="current-password"
            placeholder="ADMIN_TOKEN"
            className="h-12 w-full rounded-xl border border-rule bg-sheet px-4 text-base"
          />
          {error === "rate" ? (
            <p className="text-sm text-bad">Слишком много попыток. Подождите 15 минут.</p>
          ) : (
            error && <p className="text-sm text-bad">Неверный пароль.</p>
          )}
          <button className="btn btn-primary w-full">Войти</button>
        </form>
      </main>
    );
  }

  const [health, open, leads, invites, curators, exam] = await Promise.all([
    contentHealth(),
    listOpenReports(),
    listLeads(),
    listInvites(),
    listCurators(),
    examCompositionReport(),
  ]);
  const INVITE_STATUS = { active: "активен", used: "использован", expired: "истёк" } as const;
  const subjects = [...new Set(health.rows.map((r) => r.subject))];

  return (
    <main className="mx-auto max-w-4xl px-4 pt-6">
      <h1 className="font-serif text-3xl font-bold tracking-tight">Состояние контента</h1>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {subjects.map((s) => {
          const rows = health.rows.filter((r) => r.subject === s);
          const total = rows.reduce((n, r) => n + r.n, 0);
          const verified = rows.reduce((n, r) => n + r.verified, 0);
          const noKz = rows.reduce((n, r) => n + r.noKz, 0);
          return (
            <div key={s} className="card p-4">
              <h2 className="font-semibold">{s}</h2>
              <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-muted">Всего вопросов</dt>
                <dd className="text-right tabular-nums">{total}</dd>
                {rows.map((r) => (
                  <div key={r.status} className="contents">
                    <dt className="text-muted">Статус {r.status}</dt>
                    <dd className="text-right tabular-nums">{r.n}</dd>
                  </div>
                ))}
                <dt className="text-muted">Проверено человеком</dt>
                <dd className={`text-right tabular-nums ${verified < total ? "text-bad" : "text-good"}`}>{verified}</dd>
                <dt className="text-muted">Без казахского</dt>
                <dd className="text-right tabular-nums">{noKz}</dd>
              </dl>
            </div>
          );
        })}
      </div>

      {health.hot.length > 0 && (
        <section className="mt-6">
          <h2 className="font-serif text-xl font-bold tracking-tight">Чаще всего жалуются</h2>
          <ul className="card mt-2 divide-y divide-rule text-sm">
            {health.hot.map((h) => (
              <li key={h.questionId} className="flex justify-between gap-3 px-4 py-2">
                <span>
                  <code className="text-muted">{h.questionId}</code> <RichText html={mathToHtml(h.prompt)} />
                </span>
                <b className="tabular-nums">{h.n}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="font-serif text-xl font-bold tracking-tight">{t("ru", "adminExamTitle")}</h2>
        {exam.ok ? (
          <p className="mt-2 text-sm">{t("ru", "adminExamOk")}</p>
        ) : (
          <>
            <p className="mt-2 text-sm">{t("ru", "adminExamShort")}</p>
            <ul className="mt-2 list-inside list-disc text-sm">
              {exam.shortfall.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section id="leads" className="mt-6">
        <h2 className="font-serif text-xl font-bold tracking-tight">Заявки, новых: {leads.filter((l) => !l.handledAt).length}</h2>
        {leads.length === 0 ? (
          <p className="mt-2 text-ink-soft">Заявок пока нет.</p>
        ) : (
          <ul className="card mt-2 divide-y divide-rule text-sm">
            {leads.map((l) => (
              <li key={l.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${l.handledAt ? "text-ink-soft" : ""}`}>
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block font-semibold">
                    {l.name}{" "}
                    <a href={`https://wa.me/${l.phone.replace("+", "")}`} target="_blank" rel="noopener noreferrer" className="font-normal text-law underline underline-offset-4">
                      {l.phone}
                    </a>
                  </span>
                  <span className="text-muted">
                    {LEAD_GRADE[l.grade]}, тариф: {LEAD_PLAN[l.plan]}, язык: {l.lang === "kz" ? "казахский" : "русский"},{" "}
                    {l.createdAt.toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </span>
                {l.handledAt ? (
                  <span className="text-muted">обработана</span>
                ) : (
                  <form action={adminHandleLead}>
                    <input type="hidden" name="id" value={l.id} />
                    <button className="btn btn-quiet min-h-10 text-sm">Обработана</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="plans" className="mt-6">
        <h2 className="font-serif text-xl font-bold tracking-tight">Тарифы</h2>
        <p className="mt-1 text-sm text-muted">Выдача вручную: оплата пока вне сайта. Дата — последний день действия по Алматы.</p>
        {planMsg === "ok" && <p className="mt-2 text-sm text-good">Тариф выдан.</p>}
        {planMsg === "nouser" && <p className="mt-2 text-sm text-bad">Ученик с таким email или id не найден. Тариф выдают только ученикам.</p>}
        {planMsg === "bad" && <p className="mt-2 text-sm text-bad">Проверь данные: дата должна быть в будущем.</p>}
        <form action={grantPlanAction} className="card mt-3 grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
          <label className="block">
            <span className="text-sm text-muted">Email или id ученика</span>
            <input name="who" required className="mt-1 w-full rounded-lg border border-rule bg-paper px-3 py-2" />
          </label>
          <label className="block">
            <span className="text-sm text-muted">Тариф</span>
            <select name="plan" defaultValue="pro" className="mt-1 w-full rounded-lg border border-rule bg-paper px-3 py-2">
              {PLAN_IDS.map((p) => (
                <option key={p} value={p}>
                  {p === "starter" ? "Самостоятельно" : p === "pro" ? "С куратором" : "Мини-группа"}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-muted">Действует до (включительно)</span>
            <input name="endDate" type="date" required className="mt-1 w-full rounded-lg border border-rule bg-paper px-3 py-2" />
          </label>
          <button className="btn btn-quiet">Выдать</button>
        </form>
        <SubscriptionsEnding />
      </section>

      <AdminPayments payMsg={typeof payMsg === "string" ? payMsg : undefined} />

      <section id="accounts" className="mt-6">
        <h2 className="font-serif text-xl font-bold tracking-tight">Инвайты кураторов</h2>
        <p className="mt-1 text-sm text-ink-soft">Регистрация куратора возможна только по инвайту. Код одноразовый, действует 7 дней.</p>
        <div className="card mt-2 p-4">
          <InviteForm />
        </div>
        {invites.length > 0 && (
          <ul className="card mt-2 divide-y divide-rule text-sm">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                <span className="text-muted">создан {formatDateTime(i.createdAt.getTime(), "ru")}</span>
                <span className={i.status === "active" ? "text-good" : "text-muted"}>{INVITE_STATUS[i.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-serif text-xl font-bold tracking-tight">Сброс пароля</h2>
        <p className="mt-1 text-sm text-ink-soft">Одноразовая ссылка для тех, кто забыл пароль. Передай её человеку лично.</p>
        <div className="card mt-2 p-4">
          <ResetForm />
        </div>
      </section>

      <section id="curators" className="mt-6">
        <h2 className="font-serif text-xl font-bold tracking-tight">Кураторы ({curators.length})</h2>
        {curators.length === 0 ? (
          <p className="mt-2 text-ink-soft">Кураторов пока нет.</p>
        ) : (
          <ul className="card mt-2 divide-y divide-rule text-sm">
            {curators.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 basis-56">
                  <span className="block font-semibold">{c.name ?? "без имени"}</span>
                  <span className="text-muted">
                    {c.email}, учеников: {c.students}
                  </span>
                </span>
                {c.disabledAt ? (
                  <span className="text-bad">отключён</span>
                ) : (
                  <form action={disableCuratorAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <button className="btn btn-quiet min-h-10 text-sm text-bad">Отключить</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">Отключение: вход закрыт, ученики отвязываются, данные сохраняются.</p>
      </section>

      <section className="mt-6 pb-10">
        <h2 className="font-serif text-xl font-bold tracking-tight">Открытые жалобы ({open.length})</h2>
        {open.length === 0 ? (
          <p className="mt-2 text-ink-soft">Жалоб нет.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {open.map((r) => (
              <li key={r.id} className="card p-4 text-sm">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="rounded-full bg-bad-tint px-2.5 py-0.5 font-semibold text-bad">{REASON[r.reason] ?? r.reason}</span>
                  <span className="text-muted">
                    {r.subject}, {r.createdAt.toLocaleString("ru-RU", { timeZone: "Asia/Almaty" })}
                  </span>
                </div>
                <RichText as="p" html={mathToHtml(r.prompt)} className="mt-2 block font-medium" />
                <p className="mt-1 text-muted">
                  <code>{r.questionId}</code>
                </p>
                {r.comment && <p className="mt-2 rounded-lg bg-paper px-3 py-2">{r.comment}</p>}
                <form action={adminResolveReport} className="mt-3">
                  <input type="hidden" name="id" value={r.id} />
                  <button className="btn btn-quiet min-h-10 text-sm">Отметить исправленным</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

/** Тарифы, которые заканчиваются в ближайшие 7 дней: продлить или напомнить. */
async function SubscriptionsEnding() {
  const rows = await endingSoon(7);
  return (
    <div className="mt-4">
      <h3 className="font-semibold">Заканчиваются в ближайшие 7 дней: {rows.length}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Никто.</p>
      ) : (
        <ul className="card mt-2 divide-y divide-rule">
          {rows.map((r) => (
            <li key={`${r.userId}:${r.endsAt.getTime()}`} className="px-4 py-3 text-sm">
              <span className="font-medium">{r.name ?? r.email ?? r.userId}</span>{" "}
              <span className="text-muted">
                {r.email} · {PLAN_LABEL[r.plan]} · {r.source === "trial" ? "пробная неделя" : r.source === "payment" ? "оплата Kaspi" : "выдан вручную"} · до {formatDateTime(r.endsAt.getTime(), "ru")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const PAY_MSG: Record<string, string> = {
  approved: "Оплата подтверждена, тариф включён.",
  rejected: "Чек отклонён, ученик получил причину.",
  refunded: "Возврат оформлен, тариф закрыт.",
  not_found: "Заказ не найден.",
  state: "Этот заказ уже в другом статусе — обновите страницу.",
  reason: "Укажите причину отклонения.",
};

const PAY_STATUS: Record<string, string> = {
  awaiting_receipt: "ждём чек",
  on_review: "на проверке",
  paid: "оплачено",
  rejected: "отклонено",
  refunded: "возвращено",
};

/** Оплаты переводом на Kaspi: очередь на проверку, решения и возврат. Только админ (страница за cookie). */
async function AdminPayments({ payMsg }: { payMsg?: string }) {
  // Очередь — отдельным запросом: старые чеки на проверке не должны выпадать из-за большого числа решений
  const [queue, done] = await Promise.all([listPaymentsForAdmin(["on_review"], 200), listPaymentsForAdmin(["paid", "rejected", "refunded"], 30)]);
  return (
    <section id="payments" className="mt-6">
      <h2 className="font-serif text-xl font-bold tracking-tight">Оплаты, на проверке: {queue.length}</h2>
      <p className="mt-1 text-sm text-muted">
        Подтверждение включает тариф на месяц: с сегодня или с окончания действующего тарифа (продление). Возврат закрывает тариф этой оплаты.
      </p>
      {payMsg && PAY_MSG[payMsg] && <p className={`mt-2 text-sm ${payMsg === "approved" || payMsg === "rejected" || payMsg === "refunded" ? "text-good" : "text-bad"}`}>{PAY_MSG[payMsg]}</p>}

      {queue.length === 0 ? (
        <p className="card mt-3 p-4 text-sm text-muted">Чеков на проверке нет.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {queue.map((p) => (
            <li key={p.id} className="card space-y-3 p-4">
              <p className="font-semibold tabular-nums">
                {p.code} · {PLAN_LABEL[p.plan]} · {formatPriceKzt(p.amountKzt)}
              </p>
              <p className="text-sm text-muted">
                {p.name ?? "без имени"} · {p.email ?? "без email"} · чек {p.receiptAt ? formatDateTime(p.receiptAt.getTime(), "ru") : ""}
              </p>
              <a href={`/api/admin/receipts/${p.id}`} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold underline underline-offset-4">
                Открыть чек
              </a>
              <div className="grid gap-3 sm:grid-cols-2">
                <form action={approvePaymentAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="btn btn-primary w-full">Подтвердить</button>
                </form>
                <form action={rejectPaymentAction} className="flex gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <input name="reason" required maxLength={200} placeholder="Причина, например: не видно сумму" aria-label="Причина отклонения" className="min-w-0 flex-1 rounded-lg border border-rule bg-paper px-3 py-2 text-sm" />
                  <button className="btn btn-quiet shrink-0">Отклонить</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <>
          <h3 className="mt-6 font-semibold">Последние решения</h3>
          <ul className="mt-2 space-y-2">
            {done.map((p) => (
              <li key={p.id} className="card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span className="tabular-nums">
                  {p.code} · {PLAN_LABEL[p.plan]} · {p.name ?? "без имени"} · {PAY_STATUS[p.status]}
                </span>
                {p.status === "paid" && (
                  <span className="flex flex-wrap items-center gap-3">
                    <RefundAge from={p.receiptAt?.getTime() ?? p.createdAt.getTime()} />
                    <form action={refundPaymentAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="btn btn-quiet min-h-9 text-sm">Оформить возврат</button>
                    </form>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * Сколько прошло с оплаты (от загрузки чека) и срок оферты. Кнопку возврата не блокируем:
 * после 7 дней решение остаётся за администратором, просто видно, что срок вышел.
 */
function RefundAge({ from }: { from: number }) {
  const days = daysSincePayment(from, Date.now());
  const late = days > REFUND_OFFER_DAYS;
  return (
    <span className={`text-sm tabular-nums ${late ? "text-pending" : "text-muted"}`}>
      С оплаты прошло {days} {plural("ru", days, P_DAYS)} (по оферте — до {REFUND_OFFER_DAYS})
      {late && " · срок оферты прошёл"}
    </span>
  );
}
