import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { Header } from "@/components/header";
import { IconTimer } from "@/components/icons";
import { t } from "@/lib/i18n";
import { EXAM_SECONDS_PER_QUESTION, examPool, getSubjects } from "@/lib/practice";
import { examConfig } from "@/lib/ent-exam-spec";
import { getUserId, getLang } from "@/lib/request-context";
import { examAvailability } from "@/lib/subscriptions";
import { formatDateTime } from "@/lib/i18n";
import { getExamHistory } from "@/lib/stats";
import { subjectAccent } from "@/lib/subject-style";

export default async function ExamStartPage() {
  const lang = await getLang();
  const userId = await getUserId();
  const [subjects, pool, history] = await Promise.all([getSubjects(lang), examPool(), getExamHistory(userId, lang)]);
  // Без тарифа — 1 бесплатный пробник на предмет за 30 дней; показываем, когда будет следующий
  const availability = new Map(
    await Promise.all(subjects.map(async (s) => [s.id, userId ? await examAvailability(userId, s.id) : { allowed: true, nextAt: null }] as const)),
  );
  const anyShort = subjects.some((s) => (pool.get(s.id) ?? 0) < examConfig(s.id).size);

  return (
    <>
      <Header lang={lang} back="/" path="/exam" />
      <main className="mx-auto max-w-3xl px-4">
        <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{t(lang, "examTitle")}</h1>
        <p className="mt-2 max-w-[60ch] text-ink-soft">{t(lang, "examIntro")}</p>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {subjects.map((s, i) => {
            const n = Math.min(pool.get(s.id) ?? 0, examConfig(s.id).size);
            const min = Math.round((n * EXAM_SECONDS_PER_QUESTION) / 60);
            const accent = subjectAccent(s.id);
            const av = availability.get(s.id) ?? { allowed: true, nextAt: null };
            return (
              <form key={s.id} action={startAttempt} className="rise card relative overflow-hidden p-4 pl-6" style={{ animationDelay: `${80 + i * 90}ms` }}>
                <span className={`absolute inset-y-0 left-0 w-1.5 ${accent.bar}`} aria-hidden />
                <input type="hidden" name="mode" value="exam" />
                <input type="hidden" name="subjectId" value={s.id} />
                <h2 className="font-serif text-2xl font-bold tracking-tight">{s.name}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                  <IconTimer className="h-4 w-4" />
                  {t(lang, "examMeta", { n, min })}
                </p>
                <button className="btn btn-primary press mt-4 w-full" disabled={n === 0 || !av.allowed}>
                  {t(lang, "examStart")}
                </button>
                {!av.allowed && av.nextAt && <p className="mt-2 text-sm text-muted">{t(lang, "planExamNext", { date: formatDateTime(av.nextAt, lang) })}</p>}
              </form>
            );
          })}
        </div>
        {anyShort && <p className="mt-3 text-sm text-muted">{t(lang, "examNotFull")}</p>}
        <p className="mt-3 text-sm text-muted">{t(lang, "planExamFreeRule")}</p>

        <section className="rise mt-8" style={{ animationDelay: "280ms" }}>
          <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "examHistory")}</h2>
          {history.length ? (
            <ul className="card mt-3 divide-y divide-rule">
              {history.map((h) => (
                <li key={h.id}>
                  <Link href={`/result/${h.id}`} className="press flex items-center justify-between gap-3 px-4 py-3 hover:bg-paper">
                    <span>
                      <span className={`mr-2 inline-block h-2 w-2 rounded-full ${subjectAccent(h.subjectId).bar}`} aria-hidden />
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
            <p className="mt-2 text-ink-soft">{t(lang, "examHistoryEmpty")}</p>
          )}
        </section>
      </main>
    </>
  );
}
