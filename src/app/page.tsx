import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { startHomeworkAction } from "@/app/school-actions";
import { beginDailyAction, beginDiagnosticAction } from "@/app/plan-actions";
import { Header } from "@/components/header";
import { parseTabSubject, SubjectSwitch } from "@/components/subject-switch";
import { HomeworkBadge } from "@/components/homework-badge";
import { IconBook, IconChart, IconFlame, IconFormula, IconRepeat, IconUsers } from "@/components/icons";
import { SchoolLanding } from "@/components/school-landing";
import { formatDate, formatDateTime, P_DAYS, P_DAYS_STREAK, P_FORMULAS, P_QUESTIONS, P_TASKS, plural, t, type Lang } from "@/lib/i18n";
import { trainerSession } from "@/lib/formula-trainer";
import { getDueReviewCount, getSubjects, getTopicsOverview } from "@/lib/practice";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { getCourse, latestCuratorNote, listHomeworkForStudent, listNotifications, scoreForecast, upcomingLives } from "@/lib/school";
import { planState } from "@/lib/study-plan";
import { getUserStats } from "@/lib/stats";
import { DAILY_SIZE } from "@/lib/plan-rules";

type Hero =
  | { kind: "homework"; id: string; title: string; dueAt: number; started: boolean }
  | { kind: "diagnostic"; resume: boolean }
  | { kind: "date" }
  | { kind: "day"; resume: boolean }
  | { kind: "done" }
  | { kind: "practice" };

/** Одна главная карточка «что делать сейчас». Порядок: домашка куратора → входной тест → дата ЕНТ → задание дня → всё сделано. */
function HeroCard({ hero, lang, solvedToday, streak }: { hero: Hero; lang: Lang; solvedToday: number; streak: number }) {
  let title: string;
  let text: string | null = null;
  let action: React.ReactNode;
  let secondary: React.ReactNode = null;
  const more = (label: string) => (
    <form action={startAttempt}>
      <input type="hidden" name="mode" value="mixed" />
      <button className="min-h-11 text-sm font-semibold underline underline-offset-4">{label}</button>
    </form>
  );
  switch (hero.kind) {
    case "homework":
      title = hero.title;
      text = `${t(lang, "hwTitle")} · ${t(lang, "hwDueOn", { date: formatDate(hero.dueAt, lang) })}`;
      action = (
        <form action={startHomeworkAction}>
          <input type="hidden" name="homeworkId" value={hero.id} />
          <button className="btn btn-primary w-full">{t(lang, hero.started ? "hwContinue" : "hwStart")}</button>
        </form>
      );
      break;
    case "diagnostic":
      title = t(lang, "heroDiagTitle");
      text = t(lang, "heroDiagText");
      action = (
        <form action={beginDiagnosticAction}>
          <button className="btn btn-primary w-full">{t(lang, hero.resume ? "heroDiagResume" : "planDiagStart")}</button>
        </form>
      );
      secondary = more(t(lang, "heroDiagLater"));
      break;
    case "date":
      title = t(lang, "heroDateTitle");
      text = t(lang, "heroDateText");
      action = (
        <Link href="/plan#dates-title" className="btn btn-primary w-full">
          {t(lang, "heroDateCta")}
        </Link>
      );
      secondary = more(t(lang, "quickPractice"));
      break;
    case "day":
      title = t(lang, "planDayTitle");
      text = t(lang, "planDayText", { n: DAILY_SIZE });
      action = (
        <form action={beginDailyAction}>
          <input type="hidden" name="subject" value="math" />
          <button className="btn btn-primary w-full">{t(lang, hero.resume ? "planDayResume" : "planDayStart")}</button>
        </form>
      );
      break;
    case "done":
      title = t(lang, "heroDoneTitle");
      text = t(lang, "heroDoneText");
      action = <QuickStart label={t(lang, "heroMore")} quiet />;
      break;
    case "practice":
      title = t(lang, "quickPractice");
      text = t(lang, "quickPracticeHint");
      action = <QuickStart label={solvedToday === 0 ? t(lang, "startFirst") : t(lang, "quickPractice")} />;
      break;
  }
  return (
    <section className="ruled card mt-3 p-5" aria-labelledby="hero-title">
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span>{t(lang, "homeNext")}</span>
        <span className="flex items-center gap-1.5">
          <IconFlame className={`h-[18px] w-[18px] ${streak ? "text-pen" : "text-muted"}`} />
          {streak ? (
            <span>
              <b className="font-semibold text-ink">{streak}</b> {plural(lang, streak, P_DAYS_STREAK)}
            </span>
          ) : (
            <span>{t(lang, "todaySolved", { n: solvedToday })}</span>
          )}
        </span>
      </div>
      <h1 id="hero-title" className="mt-2 font-serif text-2xl leading-tight font-semibold">
        {hero.kind === "done" && <span className="mr-2 text-good">✓</span>}
        {title}
      </h1>
      {text && <p className="mt-1.5 leading-snug text-ink-soft">{text}</p>}
      <div className="mt-4">{action}</div>
      {secondary && <div className="mt-1 text-center">{secondary}</div>}
    </section>
  );
}

function QuickStart({ label, quiet = false }: { label: string; quiet?: boolean }) {
  return (
    <form action={startAttempt}>
      <input type="hidden" name="mode" value="mixed" />
      <button className={`btn w-full ${quiet ? "btn-quiet" : "btn-primary"}`}>{label}</button>
    </form>
  );
}

/** Строка-ссылка второстепенного занятия: иконка, текст, стрелка. Все такие строки — одним списком. */
function MoreRow({ icon, label, hint, href }: { icon: React.ReactNode; label: string; hint?: string; href: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-paper">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-law-tint text-law">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{label}</span>
          {hint && <span className="block truncate text-sm text-muted">{hint}</span>}
        </span>
        <span aria-hidden className="text-muted">
          ›
        </span>
      </Link>
    </li>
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
  const plan = me?.registered ? await planState(me.id, subj === "literacy" ? "literacy" : "math") : null;
  const mathPlan = plan?.subjectId === "math" ? plan : me?.registered ? await planState(me.id, "math") : null;
  const openHomework = homework
    .filter((h) => h.status.state === "todo" || h.status.state === "started")
    .filter((h) => h.dueAt > Date.now() - 7 * 86400_000)
    .sort((a, b) => a.dueAt - b.dueAt);
  const activeCourse = course.find((c) => c.id === subj);
  const nextLesson = activeCourse?.sections.flatMap((s) => s.lessons).find((l) => l.status !== "done");
  const note = latest?.unread ? latest : null;
  const attention = alerts.filter((n) => n.attention).length;
  const live = lives[0];

  // Главная карточка: одно действие, которое сейчас важнее всего
  const hw = openHomework[0];
  const hero: Hero = hw
    ? { kind: "homework", id: hw.id, title: hw.title ?? t(lang, "hwMixed"), dueAt: hw.dueAt, started: hw.status.state === "started" }
    : !mathPlan
      ? { kind: "practice" }
      : mathPlan.diagnostic === "pending"
        ? { kind: "diagnostic", resume: mathPlan.diagnosticAttemptId !== null }
        : mathPlan.examDate === null
          ? { kind: "date" }
          : mathPlan.today?.completed
            ? { kind: "done" }
            : { kind: "day", resume: mathPlan.today !== null };
  const restHomework = hw ? openHomework.slice(1) : openHomework;

  // Слабые темы: по плану (учитывает входной тест), без уже сильных; гостю — по общему обзору тем
  const weak = plan
    ? plan.weak.filter((w) => w.band !== "strong").map((w) => ({ id: w.topicId, name: lang === "kz" ? w.nameKz : w.nameRu, accuracy: w.accuracy }))
    : overviews
        .flat()
        .filter((tp) => tp.mastery.level === "weak")
        .slice(0, 3)
        .map((tp) => ({ id: tp.id, name: tp.name, accuracy: null as number | null }));
  const forecastScore = plan ? (plan.forecast.ready ? plan.forecast.score : null) : forecast.ready ? forecast.score : null;
  const fc = plan ? plan.forecast : forecast;
  const forecastNeed = fc.ready ? null : "need" in fc ? fc.need : null;
  const forecastMax = plan ? plan.max : subj === "literacy" ? 10 : 50;

  return (
    <>
      <Header lang={lang} path="/" />
      <main className="mx-auto max-w-3xl px-4 pb-6">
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

        <HeroCard hero={hero} lang={lang} solvedToday={stats.today} streak={stats.streak} />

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

        {!me?.registered && (
          <section className="card mt-3 flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1 basis-60">
              <div className="font-semibold">{t(lang, "guestSaveTitle")}</div>
              <p className="mt-0.5 text-sm text-ink-soft">{t(lang, "guestSaveBody")}</p>
            </div>
            <Link href="/register" className="btn btn-primary">
              {t(lang, "registerCta")}
            </Link>
          </section>
        )}

        <SubjectSwitch lang={lang} active={subj} basePath="/" />

        {/* Где я сейчас: прогноз, цель, сколько осталось */}
        <Link href={plan ? `/plan?subject=${plan.subjectId}` : "/progress"} className="card mt-3 grid grid-cols-3 divide-x divide-rule hover:border-ink-soft">
          <div className="p-4">
            <div className="text-sm text-muted">{t(lang, "statForecast")}</div>
            <div className="mt-1 font-serif text-3xl font-semibold tabular-nums">
              {forecastScore ?? "—"}
              <span className="ml-1 font-sans text-sm font-normal text-muted">/ {forecastMax}</span>
            </div>
          </div>
          <div className="p-4">
            <div className="text-sm text-muted">{t(lang, "statTarget")}</div>
            <div className="mt-1 font-serif text-3xl font-semibold tabular-nums">{plan?.targetScore ?? "—"}</div>
          </div>
          <div className="p-4">
            <div className="text-sm text-muted">{t(lang, "statDaysLeft")}</div>
            <div className="mt-1 font-serif text-3xl font-semibold tabular-nums">
              {plan?.daysLeft ?? "—"}
              {plan?.daysLeft != null && <span className="ml-1 font-sans text-sm font-normal text-muted">{plural(lang, plan.daysLeft, P_DAYS)}</span>}
            </div>
          </div>
        </Link>
        {forecastNeed !== null && <p className="mt-2 text-sm text-muted">{t(lang, "forecastNeed", { n: forecastNeed })}</p>}

        {/* Что подтянуть */}
        <section className="mt-6" aria-labelledby="weak-title">
          <h2 id="weak-title" className="font-serif text-xl font-semibold">{t(lang, "needWorkTitle")}</h2>
          {weak.length ? (
            <ul className="card mt-3 divide-y divide-rule">
              {weak.map((tp) => (
                <li key={tp.id} className="flex items-center gap-3 px-4 py-3">
                  <Link href={`/course/${tp.id}`} className="min-w-0 flex-1 leading-snug underline-offset-4 hover:underline">
                    {tp.name}
                  </Link>
                  {tp.accuracy !== null && <span className="shrink-0 text-sm text-bad tabular-nums">{Math.round(tp.accuracy * 100)}%</span>}
                  <form action={startAttempt} className="shrink-0">
                    <input type="hidden" name="mode" value="topic" />
                    <input type="hidden" name="topicId" value={tp.id} />
                    <button className="btn btn-quiet min-h-10 px-3 text-sm whitespace-nowrap">{t(lang, "practiceTopic")}</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-ink-soft">{t(lang, "needWorkEmpty")}</p>
          )}
        </section>

        {restHomework.length > 0 && (
          <section className="mt-6">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "hwTitle")}</h2>
            <ul className="mt-3 space-y-3">
              {restHomework.map((h) => (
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
                  </div>
                  <form action={startHomeworkAction}>
                    <input type="hidden" name="homeworkId" value={h.id} />
                    <button className="btn btn-quiet">{t(lang, h.status.state === "started" ? "hwContinue" : "hwStart")}</button>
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

        {/* Остальное — компактным списком, без конкуренции с главным действием */}
        <section className="mt-6" aria-labelledby="more-title">
          <h2 id="more-title" className="font-serif text-xl font-semibold">{t(lang, "homeMoreTitle")}</h2>
          <ul className="card mt-3 divide-y divide-rule overflow-hidden">
            {due > 0 && (
              <MoreRow icon={<IconRepeat className="h-5 w-5" />} href="/review" label={t(lang, "reviewStart")} hint={`${due} ${plural(lang, due, P_QUESTIONS)}`} />
            )}
            <MoreRow
              icon={<IconBook className="h-5 w-5" />}
              href={nextLesson ? `/course/${nextLesson.topicId}` : "/course"}
              label={t(lang, "continueCourse")}
              hint={nextLesson ? nextLesson.name : t(lang, "courseAllDone")}
            />
            {formula && formula.queueLength > 0 && (
              <MoreRow
                icon={<IconFormula className="h-5 w-5" />}
                href="/formulas/train"
                label={t(lang, "formulaTrainCta", { n: formula.queueLength, w: plural(lang, formula.queueLength, P_FORMULAS) })}
              />
            )}
            {isStudent && <MoreRow icon={<IconChart className="h-5 w-5" />} href="/rating" label={t(lang, "ratingTitle")} />}
          </ul>
        </section>

        <p className="mt-8 text-sm leading-relaxed text-muted">{t(lang, "demoBanner")}</p>
      </main>
    </>
  );
}
