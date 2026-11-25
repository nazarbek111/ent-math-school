import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminLogin, adminResolveReport } from "@/app/actions";
import { contentHealth, listOpenReports } from "@/lib/reports";
import { adminHandleLead } from "@/app/school-actions";
import { listLeads } from "@/lib/school";
import { isAdmin } from "@/lib/request-context";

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

export default async function AdminPage(props: PageProps<"/admin">) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < 12) notFound();
  const { error } = await props.searchParams;

  if (!(await isAdmin())) {
    return (
      <main className="mx-auto max-w-sm px-4 pt-16">
        <h1 className="font-serif text-2xl font-semibold">Вход в админку</h1>
        <form action={adminLogin} className="mt-4 space-y-3">
          <input
            name="token"
            type="password"
            autoComplete="current-password"
            placeholder="ADMIN_TOKEN"
            className="h-12 w-full rounded-xl border border-rule bg-sheet px-4 text-base"
          />
          {error && <p className="text-sm text-bad">Неверный пароль.</p>}
          <button className="btn btn-primary w-full">Войти</button>
        </form>
      </main>
    );
  }

  const [health, open, leads] = await Promise.all([contentHealth(), listOpenReports(), listLeads()]);
  const subjects = [...new Set(health.rows.map((r) => r.subject))];

  return (
    <main className="mx-auto max-w-4xl px-4 pt-6">
      <h1 className="font-serif text-3xl font-semibold">Состояние контента</h1>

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
          <h2 className="font-serif text-xl font-semibold">Чаще всего жалуются</h2>
          <ul className="card mt-2 divide-y divide-rule text-sm">
            {health.hot.map((h) => (
              <li key={h.questionId} className="flex justify-between gap-3 px-4 py-2">
                <span>
                  <code className="text-muted">{h.questionId}</code> {h.prompt}
                </span>
                <b className="tabular-nums">{h.n}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="leads" className="mt-6">
        <h2 className="font-serif text-xl font-semibold">Заявки, новых: {leads.filter((l) => !l.handledAt).length}</h2>
        {leads.length === 0 ? (
          <p className="mt-2 text-ink-soft">Заявок пока нет.</p>
        ) : (
          <ul className="card mt-2 divide-y divide-rule text-sm">
            {leads.map((l) => (
              <li key={l.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${l.handledAt ? "opacity-55" : ""}`}>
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

      <section className="mt-6 pb-10">
        <h2 className="font-serif text-xl font-semibold">Открытые жалобы ({open.length})</h2>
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
                <p className="mt-2 font-medium">{r.prompt}</p>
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
