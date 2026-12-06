import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { startHomeworkAction } from "@/app/school-actions";
import { beginDailyAction, beginDiagnosticAction } from "@/app/plan-actions";
import { Header } from "@/components/header";
import { parseTabSubject, SubjectSwitch } from "@/components/subject-switch";
import { HomeworkBadge } from "@/components/homework-badge";
import { IconBook, IconChart, IconFlame, IconFormula, IconRepeat, IconTimer, IconUsers } from "@/components/icons";
import { SchoolLanding } from "@/components/school-landing";
import { Mascot, type MascotMood } from "@/components/mascot";
import { formatDate, formatDateTime, P_DAYS_STREAK, P_FORMULAS, P_LESSONS, P_QUESTIONS, P_TASKS, plural, t, type Lang } from "@/lib/i18n";
import { trainerSession } from "@/lib/formula-trainer";
import { EXAM_SECONDS_PER_QUESTION, examPool, getDueReviewCount, getSubjects, getTopicsOverview } from "@/lib/practice";
import { examConfig } from "@/lib/ent-exam-spec";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { getCourse, latestCuratorNote, listHomeworkForStudent, listNotifications, scoreForecast, upcomingLives } from "@/lib/school";
import { planState } from "@/lib/study-plan";
import { DAILY_GOAL, getUserStats } from "@/lib/stats";
import { DAILY_SIZE } from "@/lib/plan-rules";

type Hero =
  | { kind: "homework"; id: string; title: string; dueAt: number; started: boolean }
  | { kind: "diagnostic"; resume: boolean }
  | { kind: "date" }
  | { kind: "day"; resume: boolean }
  | { kind: "done" }
  | { kind: "practice" };

/** Иллюстрация-заглушка справа в баннере: фиолетовые плашки «листа» и линия роста, поверх — маскот. Декоративная, aria-hidden. */
function HeroArt({ mood }: { mood: MascotMood }) {
  return (
    <div className="relative hidden h-44 w-48 text-law sm:block" aria-hidden>
      <svg viewBox="0 0 200 176" className="h-full w-full" fill="currentColor">
        <circle cx="100" cy="88" r="80" opacity=".12" />
        <rect x="34" y="34" width="132" height="102" rx="18" opacity=".2" />
        <rect x="52" y="54" width="62" height="9" rx="4.5" opacity=".6" />
        <rect x="52" y="72" width="96" height="9" rx="4.5" opacity=".35" />
        <rect x="52" y="90" width="76" height="9" rx="4.5" opacity=".35" />
        <path d="M48 124 L86 98 L114 112 L152 74" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="absolute -right-2 -bottom-3">
        <Mascot mood={mood} size={76} />
      </span>
    </div>
  );
}

/** Одна главная карточка «что делать сейчас». Порядок: домашка куратора → входной тест → дата ЕНТ → задание дня → всё сделано. */
function HeroCard({ hero, lang, solvedToday }: { hero: Hero; lang: Lang; solvedToday: number }) {
  let title: string;
  let text: string | null = null;
  let action: React.ReactNode;
  let secondary: React.ReactNode = null;
  const more = (label: string) => (
    <form action={startAttempt}>
      <input type="hidden" name="mode" value="mixed" />
      <button className="min-h-11 text-sm font-semibold text-law underline underline-offset-4">{label}</button>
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
  const mood: MascotMood = hero.kind === "done" ? "happy" : "idle";
  return (
    <section className="rise mt-5" style={{ animationDelay: "240ms" }} aria-labelledby="hero-title">
      <div className="hero-band relative overflow-hidden rounded-2xl border border-rule p-6 sm:p-8">
        <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-law">{t(lang, "homeNext")}</div>
            <h2 id="hero-title" className="mt-2 font-serif text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
              {hero.kind === "done" && <span className="mr-2 text-law">✓</span>}
              {title}
            </h2>
            {text && <p className="mt-2 max-w-[46ch] text-[0.98rem] leading-snug text-ink-soft">{text}</p>}
            <div className="hero-action mt-5 max-w-xs">{action}</div>
          </div>
          <HeroArt mood={mood} />
        </div>
      </div>
      {secondary && <div className="mt-2 text-center">{secondary}</div>}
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

/** Карточка-метрика: иконка в цветном кружке, подпись, крупное число, строка-дельта (зелёная, если есть что показать). */
function Metric({ icon, label, value, delta, good = false }: { icon: React.ReactNode; label: string; value: React.ReactNode; delta: React.ReactNode; good?: boolean }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-law-tint text-law">{icon}</span>
        <span className="text-sm font-semibold text-ink-soft">{label}</span>
      </div>
      <div className="mt-3 font-serif text-3xl font-extrabold tabular-nums">{value}</div>
      <div className={`mt-1 text-sm font-semibold ${good ? "text-good" : "text-muted"}`}>{delta}</div>
    </div>
  );
}

/** Строка-ссылка второстепенного занятия: иконка, текст, стрелка. Все такие строки — одним списком. */
function MoreRow({ icon, label, hint, href }: { icon: React.ReactNode; label: string; hint?: string; href: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-paper">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-law-tint text-law">{icon}</span>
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

type PlanStatus = "done" | "active" | "locked";
type PlanStep = { key: string; title: string; status: PlanStatus; text: string | null; action: React.ReactNode };

/** Таймлайн плана: пройдено — зелёная галочка, активное — фиолетовое кольцо и кнопка, закрытое — серый замок. */
function PlanTimeline({ steps, lang }: { steps: PlanStep[]; lang: Lang }) {
  return (
    <ol className="mt-4">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex gap-4 pb-5 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className="absolute top-9 bottom-0 left-[1.0625rem] w-px bg-rule" />}
          <span
            className={`relative z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full ${
              s.status === "done"
                ? "bg-progress text-white"
                : s.status === "active"
                  ? "border-2 border-law bg-sheet text-law ring-4 ring-law-tint"
                  : "bg-paper text-muted"
            }`}
            aria-hidden
          >
            {s.status === "done" ? (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 10.5 8 14.5 16 6" />
              </svg>
            ) : s.status === "active" ? (
              <span className="h-2.5 w-2.5 rounded-full bg-law" />
            ) : (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="9" width="10" height="8" rx="2" />
                <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
              </svg>
            )}
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`font-semibold ${s.status === "locked" ? "text-muted" : ""}`}>{s.title}</span>
              <span className={`text-xs font-semibold ${s.status === "done" ? "text-good" : s.status === "active" ? "text-law" : "text-muted"}`}>
                {t(lang, s.status === "done" ? "planStatusDone" : s.status === "active" ? "planStatusActive" : "planStatusLocked")}
              </span>
            </div>
            {s.status === "locked" ? (
              <p className="mt-0.5 text-sm text-muted">{t(lang, "planStepLocked")}</p>
            ) : (
              s.status === "active" && (
                <>
                  {s.text && <p className="mt-0.5 text-sm text-ink-soft">{s.text}</p>}
                  <div className="hero-action mt-2.5">{s.action}</div>
                </>
              )
            )}
          </div>
        </li>
      ))}
    </ol>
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
  const [subjects, due, course, homework, lives, latest, forecast, alerts, pool] = await Promise.all([
    getSubjects(lang),
    getDueReviewCount(userId),
    getCourse(userId, lang),
    isStudent ? listHomeworkForStudent(me.id, me.curatorId, lang) : [],
    isStudent ? upcomingLives(me.curatorId, 1, me.id) : [],
    isStudent ? latestCuratorNote(me.id) : null,
    scoreForecast(userId, subj),
    me?.registered ? listNotifications(me, lang) : [],
    examPool(),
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
  const target = plan?.targetScore ?? null;
  const gap = target !== null && forecastScore !== null ? target - forecastScore : null;

  // Таймлайн плана: три шага, как их ведёт сама логика плана (тест → дата → задание дня)
  const diagDone = mathPlan ? mathPlan.diagnostic !== "pending" : false;
  const planSteps: PlanStep[] = mathPlan
    ? [
        {
          key: "diag",
          title: t(lang, "planStepDiag"),
          status: diagDone ? "done" : "active",
          text: t(lang, "heroDiagText"),
          action: (
            <form action={beginDiagnosticAction}>
              <button className="btn btn-primary min-h-11 px-5 text-sm">{t(lang, "planStart")}</button>
            </form>
          ),
        },
        {
          key: "date",
          title: t(lang, "planStepDate"),
          status: mathPlan.examDate ? "done" : diagDone ? "active" : "locked",
          text: t(lang, "heroDateText"),
          action: (
            <Link href="/plan#dates-title" className="btn btn-primary min-h-11 px-5 text-sm">
              {t(lang, "planStart")}
            </Link>
          ),
        },
        {
          key: "day",
          title: t(lang, "planStepDay"),
          status: !mathPlan.examDate ? "locked" : mathPlan.today?.completed ? "done" : "active",
          text: t(lang, "planDayText", { n: DAILY_SIZE }),
          action: (
            <form action={beginDailyAction}>
              <input type="hidden" name="subject" value="math" />
              <button className="btn btn-primary min-h-11 px-5 text-sm">{t(lang, mathPlan.today ? "planDayResume" : "planStart")}</button>
            </form>
          ),
        },
      ]
    : [];

  // Прогресс по темам: доля задач, на которые уже отвечали, по разделам текущего предмета
  const subjIndex = Math.max(0, subjects.findIndex((s) => s.id === subj));
  const subjOverview = overviews[subjIndex] ?? overviews[0] ?? [];
  const sectionMap = new Map<string, { answered: number; total: number }>();
  for (const tp of subjOverview) {
    const cur = sectionMap.get(tp.section) ?? { answered: 0, total: 0 };
    cur.answered += tp.mastery.answered;
    cur.total += tp.mastery.total;
    sectionMap.set(tp.section, cur);
  }
  const topicRows = [...sectionMap].map(([name, v]) => ({ name, pct: v.total ? Math.round((100 * v.answered) / v.total) : 0 })).slice(0, 5);

  // Пробники по предметам: количество и время считаются из банка, как на странице /exam
  const examCards = subjects.map((s) => {
    const n = Math.min(pool.get(s.id) ?? 0, examConfig(s.id).size);
    return { id: s.id, name: s.name, n, min: Math.round((n * EXAM_SECONDS_PER_QUESTION) / 60) };
  });

  const firstName = me?.name?.split(" ")[0] ?? null;
  const thisWeek = stats.heat[stats.heat.length - 1] ?? [];
  const todayKey = thisWeek.find((d) => !d.isFuture && thisWeek.indexOf(d) === thisWeek.filter((x) => !x.isFuture).length - 1)?.day;
  const WEEKDAYS = lang === "kz" ? ["Дс", "Сс", "Ср", "Бс", "Жм", "Сб", "Жс"] : ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

  const doneLessons = activeCourse?.done ?? 0;
  const totalLessons = activeCourse?.total ?? 0;

  return (
    <>
      <Header lang={lang} path="/" wide />
      <main className="mx-auto max-w-5xl px-4 pb-8">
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

        {/* Приветствие и предмет */}
        <div className="rise mt-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted">{firstName ? t(lang, "homeHi", { name: firstName }) : t(lang, "homeHiGuest")}</p>
            <h1 className="font-serif text-2xl font-bold tracking-tight">{t(lang, "homeToday")}</h1>
          </div>
          <SubjectSwitch lang={lang} active={subj} basePath="/" />
        </div>

        {/* Баннер-герой: одно главное действие */}
        <HeroCard hero={hero} lang={lang} solvedToday={stats.today} />

        {/* Метрики: прогноз, пройдено, сегодня, серия */}
        <div className="rise mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" style={{ animationDelay: "120ms" }}>
          <Metric
            icon={<IconChart className="h-5 w-5" />}
            label={t(lang, "homeMetricForecast")}
            value={forecastScore ?? "—"}
            delta={
              forecastScore === null
                ? forecastNeed !== null
                  ? t(lang, "forecastNeed", { n: forecastNeed })
                  : t(lang, "ringSub", { max: forecastMax })
                : gap !== null && gap > 0
                  ? t(lang, "homeMetricToGoal", { n: gap })
                  : gap !== null
                    ? t(lang, "homeMetricGoalReached")
                    : t(lang, "ringSub", { max: forecastMax })
            }
            good={gap !== null}
          />
          <Metric
            icon={<IconBook className="h-5 w-5" />}
            label={t(lang, "homeMetricPassed")}
            value={doneLessons}
            delta={t(lang, "homeMetricPassedOf", { n: totalLessons, w: plural(lang, totalLessons, P_LESSONS) })}
          />
          <Metric
            icon={<IconTimer className="h-5 w-5" />}
            label={t(lang, "statToday")}
            value={stats.today}
            delta={stats.today > 0 ? t(lang, "homeMetricTodayGain", { n: stats.today }) : t(lang, "homeMetricTodayGoal", { n: DAILY_GOAL })}
            good={stats.today > 0}
          />
          <Metric
            icon={<IconFlame className="h-5 w-5" />}
            label={t(lang, "homeMetricStreak")}
            value={stats.streak}
            delta={plural(lang, stats.streak, P_DAYS_STREAK)}
            good={stats.streak > 0}
          />
        </div>

        {/* Две колонки: план подготовки и прогресс по темам */}
        <div className="rise mt-5 grid gap-4 lg:grid-cols-2" style={{ animationDelay: "180ms" }}>
          {mathPlan && (
            <section className="card p-5 sm:p-6" aria-labelledby="plan-title">
              <h2 id="plan-title" className="font-serif text-xl font-bold tracking-tight">
                {t(lang, "homePlanBlock")}
              </h2>
              <PlanTimeline steps={planSteps} lang={lang} />
            </section>
          )}

          {topicRows.length > 0 && (
            <section className={`card p-5 sm:p-6 ${mathPlan ? "" : "lg:col-span-2"}`} aria-labelledby="topics-title">
              <h2 id="topics-title" className="font-serif text-xl font-bold tracking-tight">
                {t(lang, "homeTopicsTitle")}
              </h2>
              <p className="mt-0.5 text-sm text-muted">{t(lang, "homeTopicsHint")}</p>
              <ul className="mt-4 space-y-4">
                {topicRows.map((row) => (
                  <li key={row.name}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-semibold">{row.name}</span>
                      <span className="font-semibold tabular-nums text-law">{row.pct}%</span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={row.name}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={row.pct}
                      className="h-2.5 overflow-hidden rounded-full bg-sheet-2"
                    >
                      <div className="h-full rounded-full bg-law transition-[width] duration-500" style={{ width: `${row.pct}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Неделя: дни с занятиями */}
        <section className="rise card mt-4 p-4 sm:p-5" style={{ animationDelay: "220ms" }} aria-label={t(lang, "homeWeek")}>
          <h2 className="mb-3 text-sm font-semibold text-ink-soft">{t(lang, "homeWeek")}</h2>
          <ol className="flex justify-between">
            {thisWeek.map((d, i) => {
              const isToday = d.day === todayKey;
              const done = d.count > 0;
              return (
                <li key={d.day} className="flex flex-col items-center gap-1.5">
                  <span
                    className={`grid h-10 w-10 place-items-center rounded-full text-sm font-bold ${
                      done ? "bg-progress text-white" : "bg-paper text-muted"
                    } ${isToday ? "ring-2 ring-law ring-offset-2 ring-offset-sheet" : ""}`}
                  >
                    {done ? "✓" : d.isFuture ? "" : "·"}
                  </span>
                  <span className={`text-[0.7rem] ${isToday ? "font-semibold text-ink" : "text-muted"}`}>{WEEKDAYS[i]}</span>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Слабые темы бегущей строкой */}
        {weak.length > 0 && (
          <section className="rise mt-6" style={{ animationDelay: "300ms" }} aria-labelledby="weak-title">
            <h2 id="weak-title" className="font-serif text-lg font-bold">
              {t(lang, "needWorkTitle")}
            </h2>
            <div className="-mx-4 mt-3 overflow-hidden lg:mx-0 lg:[mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
              <ul className="marquee flex w-max gap-2 px-4">
                {[...weak, ...weak, ...weak].map((tp, i) => (
                  <li key={`${tp.id}-${i}`} aria-hidden={i >= weak.length ? true : undefined}>
                    <form action={startAttempt}>
                      <input type="hidden" name="mode" value="topic" />
                      <input type="hidden" name="topicId" value={tp.id} />
                      <button
                        tabIndex={i >= weak.length ? -1 : undefined}
                        className="press flex items-center gap-2 rounded-full border border-rule bg-sheet px-4 py-2.5 text-sm whitespace-nowrap hover:border-muted"
                      >
                        <span className={`h-2 w-2 rounded-full ${tp.accuracy !== null && tp.accuracy >= 0.6 ? "bg-pending" : "bg-bad"}`} aria-hidden />
                        <span className="max-w-[14rem] truncate">{tp.name}</span>
                        {tp.accuracy !== null && <b className={tp.accuracy >= 0.6 ? "text-pending" : "text-bad"}>{Math.round(tp.accuracy * 100)}%</b>}
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {attention > 0 && (
          <Link href="/notifications" className="card mt-3 flex items-center justify-between gap-3 p-4 hover:border-ink-soft">
            <span className="font-semibold">{t(lang, "notifTitle")}</span>
            <span className="text-sm text-muted">
              {t(lang, "notifCount", { n: attention })} <span aria-hidden>›</span>
            </span>
          </Link>
        )}

        {/* Сообщение куратора — акцентная карточка лавандового оттенка */}
        {note && (
          <section className="rise mt-4 rounded-2xl border border-law bg-law-tint p-4">
            <h2 className="text-sm font-semibold text-law">{t(lang, "noteFrom")}</h2>
            <p className="mt-1 text-lg leading-snug font-semibold whitespace-pre-line">{note.text}</p>
            <p className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
              <span className="text-ink-soft">
                {note.curator}, {formatDateTime(note.at, lang)}
              </span>
              <Link href="/me#chat" className="font-semibold whitespace-nowrap text-law underline underline-offset-4">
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

        {restHomework.length > 0 && (
          <section className="mt-6">
            <h2 className="font-serif text-xl font-bold">{t(lang, "hwTitle")}</h2>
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
          <h2 id="more-title" className="font-serif text-xl font-bold">
            {t(lang, "homeMoreTitle")}
          </h2>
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
            {isStudent && <MoreRow icon={<IconFlame className="h-5 w-5" />} href="/me#achievements" label={t(lang, "achTitle")} />}
            {isStudent && <MoreRow icon={<IconChart className="h-5 w-5" />} href="/rating" label={t(lang, "ratingTitle")} />}
          </ul>
        </section>

        {/* Пробники по предметам — переход на /exam, где таймер и проверка по правилам пробника */}
        <section className="mt-8" aria-labelledby="exams-title">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="exams-title" className="font-serif text-xl font-bold">
              {t(lang, "homeExamsTitle")}
            </h2>
            <Link href="/exam" className="text-sm font-semibold text-law underline underline-offset-4">
              {t(lang, "homeExamCta")}
            </Link>
          </div>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {examCards.map((e) => (
              <li key={e.id}>
                <Link href="/exam" className="card flex items-center gap-3 p-4 hover:border-ink-soft">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-law-tint text-law">
                    <IconTimer className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{e.name}</span>
                    <span className="block text-sm text-muted">{t(lang, "examMeta", { n: e.n, min: e.min })}</span>
                  </span>
                  <span aria-hidden className="text-muted">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Градиентный CTA — на всю ширину, одна кнопка */}
        <section
          className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6 text-on-accent sm:p-7"
          style={{ background: "linear-gradient(90deg, var(--law) 0%, var(--law-2) 100%)" }}
          aria-labelledby="exam-cta-title"
        >
          <div className="min-w-0">
            <h2 id="exam-cta-title" className="font-serif text-2xl font-extrabold tracking-tight">
              {t(lang, "homeExamBannerTitle")}
            </h2>
            <p className="mt-1 text-sm opacity-90">{t(lang, "homeExamBannerText")}</p>
          </div>
          <Link href="/exam" className="btn shrink-0 bg-sheet text-law">
            {t(lang, "examStart")}
          </Link>
        </section>

        <p className="mt-8 text-sm leading-relaxed text-muted">{t(lang, "demoBanner")}</p>
      </main>
    </>
  );
}
