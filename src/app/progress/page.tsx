import Link from "next/link";
import { Header } from "@/components/header";
import { Heatmap } from "@/components/heatmap";
import { MasteryChip } from "@/components/mastery-chip";
import { P_DAYS_STREAK, plural, t } from "@/lib/i18n";
import { getSubjects, getTopicsOverview } from "@/lib/practice";
import { getUserId, getLang } from "@/lib/request-context";
import { getExamHistory, getUserStats } from "@/lib/stats";
import { scoreForecast } from "@/lib/school";
import { subjectAccent } from "@/lib/subject-style";

/** Прогноз по предметам: id предмета, подпись, ключ «из N», якорь для ссылки с главной */
const FORECASTS = [
  { id: "math", label: "subjectProfile", of: "forecastOf", anchor: "forecast" },
  { id: "literacy", label: "subjectLiteracy", of: "forecastOfLiteracy", anchor: "forecast-literacy" },
] as const;

export default async function ProgressPage() {
  const lang = await getLang();
  const userId = await getUserId();
  const [stats, subjects, exams, forecasts] = await Promise.all([
    getUserStats(userId, 20),
    getSubjects(lang),
    getExamHistory(userId, lang),
    Promise.all(FORECASTS.map((fc) => scoreForecast(userId, fc.id))),
  ]);
  const overviews = await Promise.all(subjects.map((s) => getTopicsOverview(userId, s.id, lang)));
  const acc = stats.totalAnswered ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100) : null;

  const tiles = [
    { label: t(lang, "totalAnswered"), value: String(stats.totalAnswered) },
    { label: t(lang, "totalAccuracy"), value: acc === null ? "—" : `${acc}%` },
    { label: plural(lang, stats.streak, P_DAYS_STREAK), value: String(stats.streak) },
    { label: t(lang, "activeDays"), value: String(stats.activeDays) },
  ];

  return (
    <>
      <Header lang={lang} path="/progress" />
      <main className="mx-auto max-w-3xl px-4">
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{t(lang, "progressTitle")}</h1>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map((x) => (
            <div key={x.label} className="card p-3.5">
              <div className="font-serif text-3xl font-semibold tabular-nums">{x.value}</div>
              <div className="mt-0.5 text-sm text-muted">{x.label}</div>
            </div>
          ))}
        </div>

        {/* Прогноз балла по каждому предмету: профиль из 50, грамотность из 10 */}
        {FORECASTS.map((fc, i) => {
          const f = forecasts[i];
          return (
            <section key={fc.id} id={fc.anchor} className="card mt-4 scroll-mt-6 p-4">
              <h2 className="font-serif text-xl font-semibold">
                {t(lang, "forecastTitle")} · {t(lang, fc.label)}
              </h2>
              {f.ready ? (
                <>
                  <p className="mt-2">
                    <span className="font-serif text-5xl font-semibold tabular-nums">{f.score}</span>
                    <span className="ml-2 text-ink-soft">{t(lang, fc.of)}</span>
                  </p>
                  <div className="relative mt-4 h-2 rounded-full bg-rule" aria-hidden>
                    <div className="absolute inset-y-0 left-0 rounded-full bg-law" style={{ width: `${(f.score / f.max) * 100}%` }} />
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-muted tabular-nums" aria-hidden>
                    <span>0</span>
                    <span>{f.max / 2}</span>
                    <span>{f.max}</span>
                  </div>
                  <p className="mt-3 text-sm text-muted">{t(lang, "forecastCovered", { c: f.covered, t: f.topics })}</p>
                </>
              ) : (
                <p className="mt-2 text-ink-soft">{t(lang, "forecastNeed", { n: f.need })}</p>
              )}
              <p className="mt-2 text-sm text-muted">{t(lang, "forecastHint")}</p>
            </section>
          );
        })}

        <section className="card mt-4 p-4">
          <h2 className="font-serif text-xl font-semibold">{t(lang, "activity")}</h2>
          <p className="mt-1 text-sm text-muted">{t(lang, "activityLegend")}</p>
          <div className="mt-3">
            <Heatmap cols={stats.heat} lang={lang} />
          </div>
        </section>

        {subjects.map((s, i) => {
          const accent = subjectAccent(s.id);
          return (
            <section key={s.id} className="mt-6">
              <h2 className="flex items-center gap-2 font-serif text-xl font-semibold">
                <span className={`h-3 w-3 rounded-full ${accent.bar}`} aria-hidden />
                {s.name}
              </h2>
              <ul className="card mt-3 divide-y divide-rule">
                {overviews[i].map((tp) => {
                  const p = tp.mastery.accuracy;
                  return (
                    <li key={tp.id} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 flex-1">{tp.name}</span>
                        <MasteryChip mastery={tp.mastery} lang={lang} />
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-rule" aria-hidden>
                          <div
                            className={`h-full ${accent.bar}`}
                            style={{ width: `${tp.mastery.total ? (tp.mastery.answered / tp.mastery.total) * 100 : 0}%` }}
                          />
                        </div>
                        <span className="w-24 text-right text-xs text-muted tabular-nums">
                          {tp.mastery.answered}/{tp.mastery.total}
                          {p !== null && `, ${Math.round(p * 100)}%`}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        <section className="mt-6">
          <h2 className="font-serif text-xl font-semibold">{t(lang, "examHistory")}</h2>
          {exams.length ? (
            <ul className="card mt-3 divide-y divide-rule">
              {exams.map((h) => (
                <li key={h.id}>
                  <Link href={`/result/${h.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper">
                    <span>
                      {h.subject}
                      <span className="ml-2 text-sm text-muted">
                        {new Date(h.finishedAt).toLocaleDateString(lang === "kz" ? "kk-KZ" : "ru-RU", {
                          day: "numeric",
                          month: "short",
                          timeZone: "Asia/Almaty",
                        })}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">{h.points}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-ink-soft">
              {t(lang, "examHistoryEmpty")}{" "}
              <Link href="/exam" className="font-semibold underline underline-offset-4">
                {t(lang, "examStart")}
              </Link>
            </p>
          )}
        </section>
      </main>
    </>
  );
}
