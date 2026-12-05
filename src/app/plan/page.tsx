import Link from "next/link";
import { redirect } from "next/navigation";
import { startAttempt } from "@/app/actions";
import { beginDailyAction, beginDiagnosticAction, savePlanAction, skipDiagnosticAction } from "@/app/plan-actions";
import { Header } from "@/components/header";
import { almatyDateKey, dayAdd, DAILY_SIZE } from "@/lib/plan-rules";
import { getSubjects, PROFILE_SUBJECT } from "@/lib/practice";
import { formatDate, P_DAYS, P_DAYS_STREAK, P_POINTS, plural, t, type DictKey, type Lang } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { isPlanSubject, planState } from "@/lib/study-plan";
import { ProgressRing } from "@/components/progress-ring";

const ERRORS: Record<string, DictKey> = {
  date: "planErrDate",
  target: "planErrTarget",
  nodate: "planDayNeedDate",
  diagnostic: "planErrDiagnostic",
};

function Banner({ tone, children }: { tone: "good" | "pending" | "bad"; children: React.ReactNode }) {
  const cls = tone === "good" ? "bg-good-tint text-good" : tone === "pending" ? "bg-pending-tint text-pending" : "bg-bad-tint text-bad";
  return <p className={`mt-4 rounded-xl px-3 py-2 text-sm ${cls}`} role={tone === "bad" ? "alert" : "status"}>{children}</p>;
}

export default async function PlanPage(props: PageProps<"/plan">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login?next=plan");
  const sp = await props.searchParams;
  const rawSubject = typeof sp.subject === "string" ? sp.subject : null;
  const subject = isPlanSubject(rawSubject) ? rawSubject : PROFILE_SUBJECT;
  const subjects = await getSubjects(lang);
  const state = await planState(me.id, subject);
  const max = state.max;
  const today = almatyDateKey(Date.now());
  const minDate = dayAdd(today, 1);
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  const isProfile = subject === PROFILE_SUBJECT;
  const dayCount = DAILY_SIZE;

  return (
    <>
      <Header lang={lang} back="/" path="/plan" />
      <main className="mx-auto max-w-2xl px-4 pb-24">
        <h1 className="rise mt-6 font-serif text-3xl font-bold tracking-tight">{t(lang, "planTitle")}</h1>
        <p className="mt-1 text-sm text-muted">{t(lang, "planSubtitle")}</p>

        <nav className="mt-4 flex gap-2" aria-label={t(lang, "planSubjectNav")}>
          {subjects.map((s) => (
            <Link
              key={s.id}
              href={`/plan?subject=${s.id}`}
              aria-current={s.id === subject ? "page" : undefined}
              className={`press rounded-full border px-3 py-1.5 text-sm font-semibold ${s.id === subject ? "border-law bg-law text-on-accent" : "border-rule bg-sheet text-ink-soft"}`}
            >
              {s.name}
            </Link>
          ))}
        </nav>

        {error && <Banner tone="bad">{t(lang, error, error === "planErrTarget" ? { max } : undefined)}</Banner>}
        {sp.saved === "1" && <Banner tone="good">{t(lang, "planSaved")}</Banner>}
        {sp.skipped === "1" && <Banner tone="pending">{t(lang, "planSkipped")}</Banner>}
        {sp.done === "1" && <Banner tone="good">{t(lang, "planDayDone")}</Banner>}

        {/* 1. Диагностика — только по профилю */}
        {isProfile && state.diagnostic === "pending" && (
          <section className="rise card mt-6 p-5" style={{ animationDelay: "60ms" }} aria-labelledby="diag-title">
            <h2 id="diag-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, "planDiagTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t(lang, "planDiagText")}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <form action={beginDiagnosticAction}>
                <button className="btn btn-primary press w-full">{t(lang, "planDiagStart")}</button>
              </form>
              <form action={skipDiagnosticAction}>
                <button className="btn w-full">{t(lang, "planDiagSkip")}</button>
              </form>
            </div>
          </section>
        )}
        {isProfile && state.diagnostic === "done" && state.diagnosticAttemptId && (
          <p className="mt-6 text-sm">
            <Link href={`/plan/diagnostic/${state.diagnosticAttemptId}`} className="underline underline-offset-4">
              {t(lang, "planDiagResultTitle")} →
            </Link>
          </p>
        )}

        {state.examDate !== null ? (
          <>
        {/* 3. Задание на сегодня и серия */}
        <section className="rise card mt-6 p-5" style={{ animationDelay: "130ms" }} aria-labelledby="day-title">
          <h2 id="day-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, "planDayTitle")}</h2>
          <p className="mt-2 text-sm text-muted">{t(lang, "planDayText", { n: dayCount })}</p>
          <p className="mt-1 text-xs text-muted">{t(lang, "planDayLimitHint")}</p>
          <div className="mt-4">
            {state.today?.completed ? (
              <p className="font-semibold text-good">{t(lang, "planDayDone")}</p>
            ) : state.examDate === null ? (
              <p className="text-sm text-muted">{t(lang, "planDayNeedDate")}</p>
            ) : (
              <form action={beginDailyAction}>
                <input type="hidden" name="subject" value={subject} />
                <button className="btn btn-primary press w-full">{t(lang, state.today ? "planDayResume" : "planDayStart")}</button>
              </form>
            )}
          </div>
          <p className="mt-4 text-sm">
            {state.streak > 0 ? (
              <span className="font-semibold">
                {state.streak} {plural(lang, state.streak, P_DAYS_STREAK)}
              </span>
            ) : (
              <span className="text-muted">{t(lang, "planStreakNone")}</span>
            )}
          </p>
        </section>

        {/* 2. Дата ЕНТ и цель */}
        <section id="dates" className="card mt-6 p-5" aria-labelledby="dates-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="dates-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, "planEditDates")}</h2>
            {state.daysLeft !== null && (
              <span className="text-sm font-semibold">
                {state.daysLeft === 0
                  ? t(lang, "planDaysToday")
                  : t(lang, "planDaysLeft", { n: state.daysLeft, days: plural(lang, state.daysLeft, P_DAYS) })}
              </span>
            )}
          </div>
          {state.examDate === null && <p className="mt-2 text-sm text-muted">{t(lang, "planNoDate")}</p>}
          {state.examDate !== null && (
            <p className="mt-1 text-sm text-ink-soft tabular-nums">
              {formatDate(Date.parse(`${state.examDate}T12:00:00+05:00`), lang)}
              {state.targetScore !== null && ` · ${t(lang, "statTarget").toLowerCase()} ${state.targetScore} / ${max}`}
            </p>
          )}
          <details className="group mt-3" open={state.examDate === null}>
            <summary className={`cursor-pointer text-sm font-semibold underline underline-offset-4 ${state.examDate === null ? "hidden" : ""}`}>
              {t(lang, "planChange")}
            </summary>
          <form action={savePlanAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <input type="hidden" name="subject" value={subject} />
            <label className="grid gap-1 text-sm">
              {t(lang, "planExamDate")}
              <input type="date" name="examDate" required min={minDate} defaultValue={state.examDate ?? ""} className="rounded-lg border border-rule bg-sheet px-3 py-2" />
            </label>
            <label className="grid gap-1 text-sm">
              {t(lang, "planTarget", { max })}
              <input
                type="number"
                name="targetScore"
                required
                min={0}
                max={max}
                step={1}
                defaultValue={state.targetScore ?? undefined}
                className="rounded-lg border border-rule bg-sheet px-3 py-2"
              />
            </label>
            <button className="btn btn-primary">{t(lang, "planSave")}</button>
          </form>
          </details>
        </section>

          </>
        ) : (
          <>
        {/* 2. Дата ЕНТ и цель */}
        <section id="dates" className="card mt-6 p-5" aria-labelledby="dates-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="dates-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, "planEditDates")}</h2>
            {state.daysLeft !== null && (
              <span className="text-sm font-semibold">
                {state.daysLeft === 0
                  ? t(lang, "planDaysToday")
                  : t(lang, "planDaysLeft", { n: state.daysLeft, days: plural(lang, state.daysLeft, P_DAYS) })}
              </span>
            )}
          </div>
          {state.examDate === null && <p className="mt-2 text-sm text-muted">{t(lang, "planNoDate")}</p>}
          {state.examDate !== null && (
            <p className="mt-1 text-sm text-ink-soft tabular-nums">
              {formatDate(Date.parse(`${state.examDate}T12:00:00+05:00`), lang)}
              {state.targetScore !== null && ` · ${t(lang, "statTarget").toLowerCase()} ${state.targetScore} / ${max}`}
            </p>
          )}
          <details className="group mt-3" open={state.examDate === null}>
            <summary className={`cursor-pointer text-sm font-semibold underline underline-offset-4 ${state.examDate === null ? "hidden" : ""}`}>
              {t(lang, "planChange")}
            </summary>
          <form action={savePlanAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <input type="hidden" name="subject" value={subject} />
            <label className="grid gap-1 text-sm">
              {t(lang, "planExamDate")}
              <input type="date" name="examDate" required min={minDate} defaultValue={state.examDate ?? ""} className="rounded-lg border border-rule bg-sheet px-3 py-2" />
            </label>
            <label className="grid gap-1 text-sm">
              {t(lang, "planTarget", { max })}
              <input
                type="number"
                name="targetScore"
                required
                min={0}
                max={max}
                step={1}
                defaultValue={state.targetScore ?? undefined}
                className="rounded-lg border border-rule bg-sheet px-3 py-2"
              />
            </label>
            <button className="btn btn-primary">{t(lang, "planSave")}</button>
          </form>
          </details>
        </section>

        {/* 3. Задание на сегодня и серия */}
        <section className="rise card mt-6 p-5" style={{ animationDelay: "200ms" }} aria-labelledby="day-title">
          <h2 id="day-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, "planDayTitle")}</h2>
          <p className="mt-2 text-sm text-muted">{t(lang, "planDayText", { n: dayCount })}</p>
          <p className="mt-1 text-xs text-muted">{t(lang, "planDayLimitHint")}</p>
          <div className="mt-4">
            {state.today?.completed ? (
              <p className="font-semibold text-good">{t(lang, "planDayDone")}</p>
            ) : state.examDate === null ? (
              <p className="text-sm text-muted">{t(lang, "planDayNeedDate")}</p>
            ) : (
              <form action={beginDailyAction}>
                <input type="hidden" name="subject" value={subject} />
                <button className="btn btn-primary press w-full">{t(lang, state.today ? "planDayResume" : "planDayStart")}</button>
              </form>
            )}
          </div>
          <p className="mt-4 text-sm">
            {state.streak > 0 ? (
              <span className="font-semibold">
                {state.streak} {plural(lang, state.streak, P_DAYS_STREAK)}
              </span>
            ) : (
              <span className="text-muted">{t(lang, "planStreakNone")}</span>
            )}
          </p>
        </section>

          </>
        )}

        {/* 4. Прогноз → цель */}
        <section className="rise card mt-6 p-5" style={{ animationDelay: "270ms" }} aria-labelledby="forecast-title">
          <h2 id="forecast-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, "planForecastTitle")}</h2>
          {state.forecast.ready ? (
            <>
              <div className="mt-3 flex items-center gap-5">
                <ProgressRing value={state.forecast.score / max} size={96} textClass="font-serif text-2xl">
                  {state.forecast.score}
                </ProgressRing>
                <p className="text-sm text-muted tabular-nums">
                  / {max}
                  {state.targetScore !== null && <span className="ml-2">→ {state.targetScore}</span>}
                </p>
              </div>
              {state.targetScore !== null && (
                <p className="mt-1 text-sm text-muted">
                  {state.forecast.score >= state.targetScore
                    ? t(lang, "planGoalReached")
                    : `${state.targetScore - state.forecast.score} ${plural(lang, state.targetScore - state.forecast.score, P_POINTS)}`}
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">{t(lang, "planForecastNone", { n: state.forecast.need })}</p>
          )}
        </section>

        {/* 5. Карта разделов и слабые темы */}
        <section className="rise card mt-6 p-5" style={{ animationDelay: "340ms" }} aria-labelledby="sections-title">
          <h2 id="sections-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, "planSectionsTitle")}</h2>
          <ul className="mt-3 divide-y divide-rule">
            {state.sections.map((s) => (
              <li key={s.topicId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 leading-snug">{lang === "kz" ? s.nameKz : s.nameRu}</span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums text-muted">
                  {s.accuracy !== null && <span>{Math.round(s.accuracy * 100)}%</span>}
                  <BandChip band={s.band} answered={s.answered} lang={lang} />
                </span>
              </li>
            ))}
          </ul>
          <h3 className="mt-5 text-sm font-semibold">{t(lang, "planWeakTitle")}</h3>
          {state.weak.length ? (
            <ul className="mt-2 space-y-2">
              {state.weak.map((w) => (
                <li key={w.topicId} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 text-sm leading-snug">{lang === "kz" ? w.nameKz : w.nameRu}</span>
                  <form action={startAttempt}>
                    <input type="hidden" name="mode" value="topic" />
                    <input type="hidden" name="topicId" value={w.topicId} />
                    <input type="hidden" name="subjectId" value={subject} />
                    <button className="btn btn-quiet min-h-10 px-3 text-sm whitespace-nowrap">{t(lang, "practiceTopic")}</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{t(lang, "planWeakEmpty")}</p>
          )}
        </section>

      </main>
    </>
  );
}

const BAND_STYLE = {
  unknown: "bg-rule text-ink-soft",
  weak: "bg-bad-tint text-bad",
  mid: "bg-pending-tint text-pending",
  strong: "bg-good-tint text-good",
} as const;

/** Полоса освоения раздела. Тема с 1–2 ответами помечается «мало ответов», как в профиле. */
function BandChip({ band, answered, lang }: { band: keyof typeof BAND_STYLE; answered: number; lang: Lang }) {
  const key: DictKey = band === "unknown" ? "levelNew" : band === "weak" ? "levelWeak" : band === "mid" ? "levelOk" : "levelStrong";
  // 1–2 ответа — ещё не вывод: нейтральный цвет, иначе «мало ответов» выглядит то успехом, то провалом
  const few = answered > 0 && answered < 3;
  const label = few ? t(lang, "levelFew") : t(lang, key);
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${few ? BAND_STYLE.unknown : BAND_STYLE[band]}`}>{label}</span>;
}
