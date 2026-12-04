import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { startHomeworkAction } from "@/app/school-actions";
import { GoalRing } from "@/components/goal-ring";
import { Header } from "@/components/header";
import { Heatmap } from "@/components/heatmap";
import { parseTabSubject, SubjectSwitch } from "@/components/subject-switch";
import { HomeworkBadge } from "@/components/homework-badge";
import { IconFlame, IconFormula, IconRepeat, IconUsers } from "@/components/icons";
import { SchoolLanding } from "@/components/school-landing";
import { formatDate, formatDateTime, P_DAYS, P_DAYS_STREAK, P_FORMULAS, P_QUESTIONS, P_TASKS, plural, t, type Lang } from "@/lib/i18n";
import { trainerSession } from "@/lib/formula-trainer";
import { getDueReviewCount, getSubjects, getTopicsOverview } from "@/lib/practice";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { getCourse, latestCuratorNote, listHomeworkForStudent, listNotifications, scoreForecast, upcomingLives } from "@/lib/school";
import { planState } from "@/lib/study-plan";
import { DAILY_GOAL, getUserStats } from "@/lib/stats";

async function PlanCard({ subject, userId, lang }: { subject: "math" | "literacy"; userId: string; lang: Lang }) {
  const plan = await planState(userId, subject);
  const href = `/plan?subject=${subject}`;
  const body = !plan.examDate ? (
    <p className="mt-1 leading-snug text-ink-soft">{t(lang, "homePlanCta")}</p>
  ) : (
    <>
      <p className="mt-1 font-semibold tabular-nums">
        {t(lang, "homePlanLine", {
          score: plan.forecast.ready ? plan.forecast.score : "—",
          target: plan.targetScore ?? "—",
          days: `${plan.daysLeft ?? 0} ${plural(lang, plan.daysLeft ?? 0, P_DAYS)}`,
        })}
      </p>
      {!plan.forecast.ready && <p className="mt-1 text-sm text-muted">{t(lang, "homePlanNoForecast")}</p>}
    </>
  );
  return (
    <Link href={href} className="card mt-3 block p-4 hover:border-ink-soft">
      <div className="text-sm text-muted">{t(lang, "homePlanTitle")}</div>
      {body}
    </Link>
  );
}

function QuickStart({ label }: { label: string }) {
  return (
    <form action={startAttempt}>
      <input type="hidden" name="mode" value="mixed" />
      <button className="btn btn-primary w-full">{label}</button>
    </form>
  );
}

export default async function HomePage(props: PageProps<"/">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  const userId = me?.id ?? null;
  const { deleted, subject } = await props.searchParams;
  const subj = parseTabSubject(subject);
  const stats = await getUserStats(userId, 12);
  const isNew = stats.totalAnswered === 0;

  // Новый посетитель без аккаунта видит витрину школы
  if (isNew && !me?.registered) {
    return (
      <>
        <Header lang={lang} path="/" wide />
        {deleted && (
          <p className="mx-auto mt-3 max-w-5xl px-4">
            <span className="block rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "deleted")}</span>
          </p>
        )}
        <SchoolLanding lang={lang} />
      </>
    );
  }

  const isStudent = me?.registered && me.role === "student";
  const [subjects, due, course, homework, lives, latest, forecast, alerts] = await Promise.all([
    getSubjects(lang),
    getDueReviewCount(userId),
    getCourse(userId, lang),
    isStudent ? listHomeworkForStudent(me.id, me.curatorId, lang) : [],
    isStudent ? upcomingLives(me.curatorId, 1, me.id) : [],
    isStudent ? latestCuratorNote(me.id) : null,
    scoreForecast(userId, subj),
    me?.registered ? listNotifications(me, lang) : [],
  ]);
  const overviews = await Promise.all(subjects.map((s) => getTopicsOverview(userId, s.id, lang)));
  const formula = me ? await trainerSession({ id: me.id, registered: me.registered }, lang) : null;
  const weak = overviews.flat().filter((tp) => tp.mastery.level === "weak");
  const left = Math.max(DAILY_GOAL - stats.today, 0);
  const openHomework = homework.filter((h) => h.status.state === "todo" || h.status.state === "started").filter((h) => h.dueAt > Date.now() - 7 * 86400_000);
  const activeCourse = course.find((c) => c.id === subj);
  const nextLesson = activeCourse?.sections.flatMap((s) => s.lessons).find((l) => l.status !== "done");
  const note = latest?.unread ? latest : null;
  const attention = alerts.filter((n) => n.attention).length;
  const live = lives[0];

  return (
    <>
      <Header lang={lang} path="/" />
      <main className="mx-auto max-w-3xl px-4">
        {deleted && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "deleted")}</p>}

        {me?.registered && me.role === "curator" && (
          <Link href="/curator" className="card mt-3 flex items-center gap-3 border-2 border-law p-4 hover:bg-paper">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-law-tint text-law">
              <IconUsers className="h-6 w-6" />
            </span>
            <span className="flex-1 font-semibold">{t(lang, "homeCuratorCard")}</span>
            <span aria-hidden>›</span>
          </Link>
        )}

        {/* Сегодня: цель дня, серия, быстрая тренировка */}
        <section className="ruled card mt-3 p-4 sm:p-5">
          <div className="flex items-center gap-4">
            <GoalRing value={stats.today} goal={DAILY_GOAL} />
            <div className="min-w-0 flex-1">
              <div className="text-sm text-muted">{t(lang, "today")}</div>
              <div className="text-lg leading-snug font-semibold">{left === 0 ? t(lang, "goalDone") : t(lang, "goalLeft", { n: left })}</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-sm">
                <IconFlame className={`h-[18px] w-[18px] ${stats.streak ? "text-pen" : "text-muted"}`} />
                {stats.streak ? (
                  <span>
                    <b className="font-semibold">{stats.streak}</b> {plural(lang, stats.streak, P_DAYS_STREAK)}
                  </span>
                ) : (
                  <span className="text-muted">{t(lang, "streakZero")}</span>
                )}
              </div>
            </div>
          </div>
          <div className="mt-4">
            <QuickStart label={isNew ? t(lang, "startFirst") : t(lang, "quickPractice")} />
            <p className="mt-2 text-center text-xs text-muted">{t(lang, "quickPracticeHint")}</p>
          </div>
        </section>

        {attention > 0 && (
          <Link href="/notifications" className="card mt-3 flex items-center justify-between gap-3 p-4 hover:border-ink-soft">
            <span className="font-semibold">{t(lang, "notifTitle")}</span>
            <span className="text-sm text-muted">
              {t(lang, "notifCount", { n: attention })} <span aria-hidden>›</span>
            </span>
          </Link>
        )}

        {/* Сообщение куратора — красной ручкой, как пометка в тетради */}
        {note && (
          <section className="graph-paper notebook-margin mt-4 overflow-hidden rounded-2xl border border-rule py-4 pr-4 pl-16">
            <h2 className="text-sm font-semibold text-ink-soft">{t(lang, "noteFrom")}</h2>
            <p className="pen-note mt-1 text-[1.4rem] whitespace-pre-line">{note.text}</p>
            <p className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
              <span className="text-muted">
                {note.curator}, {formatDateTime(note.at, lang)}
              </span>
              <Link href="/me#chat" className="font-semibold whitespace-nowrap underline underline-offset-4">
                {t(lang, "notesAll")}
              </Link>
            </p>
          </section>
        )}

        {openHomework.length > 0 && (
          <section className="mt-4">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "hwTitle")}</h2>
            <ul className="mt-3 space-y-3">
              {openHomework.map((h) => (
                <li key={h.id} className="card flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1 basis-52">
                    <div className="font-semibold">{h.title ?? t(lang, "hwMixed")}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-muted">
                      {t(lang, "hwDueOn", { date: formatDate(h.dueAt, lang) })}
                      <span>
                        · {h.taskCount} {plural(lang, h.taskCount, P_TASKS)}
                      </span>
                      <HomeworkBadge status={h.status} dueAt={h.dueAt} lang={lang} />
                    </div>
                    {h.comment && <p className="mt-1 text-sm text-ink-soft">{h.comment}</p>}
                  </div>
                  <form action={startHomeworkAction}>
                    <input type="hidden" name="homeworkId" value={h.id} />
                    <button className="btn btn-primary">{t(lang, h.status.state === "started" ? "hwContinue" : "hwStart")}</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}

        {live && (
          <section className="card mt-4 flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1 basis-52">
              <div className="text-sm text-muted">
                {t(lang, "liveNext")}
                {live.startsAt <= Date.now() && <span className="ml-2 font-semibold text-pen">{t(lang, "liveNow")}</span>}
              </div>
              <div className="font-semibold">{live.title}</div>
              <div className="text-sm text-ink-soft">{formatDateTime(live.startsAt, lang)}</div>
            </div>
            <a href={live.url} target="_blank" rel="noopener noreferrer" className="btn btn-quiet">
              {t(lang, "liveJoin")}
            </a>
          </section>
        )}

        {!me?.registered && (
          <section className="card mt-4 flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1 basis-60">
              <div className="font-semibold">{t(lang, "guestSaveTitle")}</div>
              <p className="mt-0.5 text-sm text-ink-soft">{t(lang, "guestSaveBody")}</p>
            </div>
            <Link href="/register" className="btn btn-primary">
              {t(lang, "registerCta")}
            </Link>
          </section>
        )}

        {due > 0 && (
          <form action={startAttempt} className="mt-4">
            <input type="hidden" name="mode" value="review" />
            <button className="card flex w-full items-center gap-3 border-2 border-ink p-4 text-left hover:bg-paper">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ink text-on-ink">
                <IconRepeat className="h-6 w-6" />
              </span>
              <span className="flex-1">
                <span className="block text-sm text-muted">{t(lang, "reviewDue")}</span>
                <span className="block font-semibold">
                  {due} {plural(lang, due, P_QUESTIONS)}
                </span>
              </span>
              <span className="text-sm font-semibold">{t(lang, "reviewStart")}</span>
            </button>
          </form>
        )}

        {formula && formula.queueLength > 0 && (
          <Link href="/formulas/train" className="card mt-4 flex items-center gap-3 p-4 hover:border-ink-soft">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-law-tint text-law">
              <IconFormula className="h-6 w-6" />
            </span>
            <span className="flex-1 font-semibold">
              {t(lang, "formulaTrainCta", { n: formula.queueLength, w: plural(lang, formula.queueLength, P_FORMULAS) })}
            </span>
            <span aria-hidden>›</span>
          </Link>
        )}

        <SubjectSwitch lang={lang} active={subj} basePath="/" />

        {/* Курс и прогноз — рядом на широком экране */}
        <section className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link href={nextLesson ? `/course/${nextLesson.topicId}` : "/course"} className="card block p-4 hover:border-ink-soft">
            <div className="text-sm text-muted">{t(lang, "continueCourse")}</div>
            <div className="mt-1 font-serif text-xl font-semibold">{nextLesson ? nextLesson.name : t(lang, "courseAllDone")}</div>
            {activeCourse && (
              <>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden>
                  <div className="h-full rounded-full bg-good" style={{ width: `${(activeCourse.done / Math.max(activeCourse.total, 1)) * 100}%` }} />
                </div>
                <div className="mt-1.5 text-sm text-muted">{t(lang, "courseProgress", { done: activeCourse.done, total: activeCourse.total })}</div>
              </>
            )}
          </Link>

          <Link href={subj === "literacy" ? "/progress#forecast-literacy" : "/progress#forecast"} className="card block p-4 hover:border-ink-soft">
            <div className="text-sm text-muted">{t(lang, "forecastTitle")}</div>
            {forecast.ready ? (
              <>
                <div className="mt-1 font-serif text-4xl font-semibold tabular-nums">
                  {forecast.score}
                  <span className="ml-1.5 font-sans text-sm font-normal text-muted">{t(lang, subj === "literacy" ? "forecastOfLiteracy" : "forecastOf")}</span>
                </div>
                <div className="mt-1 text-sm text-muted">{t(lang, "forecastCovered", { c: forecast.covered, t: forecast.topics })}</div>
              </>
            ) : (
              <p className="mt-1 leading-snug text-ink-soft">{t(lang, "forecastNeed", { n: forecast.need })}</p>
            )}
          </Link>
        </section>

        {/* План до ЕНТ: прогноз → цель и сколько дней осталось */}
        {me?.registered && <PlanCard subject={subj === "literacy" ? "literacy" : "math"} userId={me.id} lang={lang} />}

        {isStudent && (
          <Link href="/rating" className="mt-3 flex min-h-12 items-center justify-between rounded-xl border border-rule px-4 font-semibold hover:border-ink-soft">
            {t(lang, "ratingTitle")}
            <span aria-hidden>›</span>
          </Link>
        )}

        {!isNew && (
          <section className="card mt-6 p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-xl font-semibold">{t(lang, "activity")}</h2>
              <Link href="/progress" className="text-sm font-medium text-ink-soft underline underline-offset-4">
                {t(lang, "navProgress")}
              </Link>
            </div>
            <div className="mt-3">
              <Heatmap cols={stats.heat} lang={lang} />
            </div>
          </section>
        )}

        <section className="mt-6">
          <h2 className="font-serif text-xl font-semibold">{t(lang, "weakTopics")}</h2>
          {weak.length ? (
            <ul className="card mt-3 divide-y divide-rule">
              {weak.map((tp) => (
                <li key={tp.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <Link href={`/course/${tp.id}`} className="underline-offset-4 hover:underline">
                    {tp.name}
                  </Link>
                  <form action={startAttempt}>
                    <input type="hidden" name="mode" value="topic" />
                    <input type="hidden" name="topicId" value={tp.id} />
                    <button className="min-h-11 text-sm font-semibold underline underline-offset-4">{t(lang, "practiceTopic")}</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-ink-soft">{t(lang, "weakEmpty")}</p>
          )}
        </section>

        <p className="mt-6 rounded-xl border border-pending/30 bg-pending-tint px-3 py-2 text-sm text-pending">{t(lang, "demoBanner")}</p>
      </main>
    </>
  );
}
