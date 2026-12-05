import Link from "next/link";
import { notFound } from "next/navigation";
import { startAttempt } from "@/app/actions";
import { markRead } from "@/app/school-actions";
import { Header } from "@/components/header";
import { MasteryChip } from "@/components/mastery-chip";
import { Quiz } from "@/components/quiz";
import { RichText } from "@/components/rich-text";
import { StepSolver } from "@/components/step-solver";
import { t, pick } from "@/lib/i18n";
import { mathToHtml } from "@/lib/math";
import { getAttemptView, getSelfCheckAttempt } from "@/lib/practice";
import { formulas, getLesson } from "@/lib/reference-data";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { getCourse, isLessonRead } from "@/lib/school";
import { ProgressRing } from "@/components/progress-ring";

export default async function LessonPage(props: PageProps<"/course/[topic]">) {
  const { topic } = await props.params;
  const lang = await getLang();
  const me = await getCurrentUser();
  const lesson = getLesson(topic);
  if (!lesson) notFound();

  const [course, read] = await Promise.all([getCourse(me?.id ?? null, lang), isLessonRead(me?.id ?? null, topic)]);
  const all = course.flatMap((s) => s.sections.flatMap((sec) => sec.lessons.map((l) => ({ ...l, section: sec.name }))));
  const idx = all.findIndex((l) => l.topicId === topic);
  if (idx < 0) notFound();
  const cur = all[idx];
  const prev = all[idx - 1];
  const next = all[idx + 1];
  const tx = (b: { ru: string; kz?: string }) => pick(lang, b.ru, b.kz).text;
  const html = (b: { ru: string; kz?: string }) => mathToHtml(tx(b));
  const lessonFormulas = lesson.formulas.map((id) => formulas.terms.find((f) => f.id === id)!).filter(Boolean);

  // «Проверь себя»: попытка из 3 задач темы (только для вошедших)
  const selfCheckView = me ? await getSelfCheckView(me.id, topic, lesson.selfCheck, lang) : null;

  return (
    <>
      <Header lang={lang} back="/course" path={`/course/${topic}`} title={t(lang, "navCourse")} />
      <main className="mx-auto max-w-3xl px-4">
        <p className="rise mt-3 text-sm text-muted">{cur.section}</p>
        <div className="rise mt-1 flex items-center gap-4" style={{ animationDelay: "60ms" }}>
          <ProgressRing value={cur.mastery.total > 0 ? cur.mastery.answered / cur.mastery.total : 0} size={64}>
            {cur.mastery.answered}/{cur.mastery.total}
          </ProgressRing>
          <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">{cur.name}</h1>
        </div>
        <p className="mt-2 text-ink-soft">{t(lang, "lessonMeta", { min: cur.minutes, n: cur.mastery.total })}</p>

        <article className="mt-6 space-y-8">
          <section>
            <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "lessonTheory")}</h2>
            <div className="mt-3 space-y-3 text-[1.05rem] leading-[1.75]">
              {lesson.theory.map((p, i) => (
                <RichText key={i} as="p" html={html(p)} className="block max-w-[68ch]" />
              ))}
            </div>
          </section>

          {lessonFormulas.length > 0 && (
            <section>
              <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "lessonFormulas")}</h2>
              <ul className="card mt-3 divide-y divide-rule">
                {lessonFormulas.map((f) => (
                  <li key={f.id} className="px-4 py-3">
                    <span className="block text-sm text-muted">{lang === "kz" ? f.termKz : f.termRu}</span>
                    <RichText html={mathToHtml(lang === "kz" ? f.defKz : f.defRu)} className="mt-0.5 block font-serif text-lg" />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "lessonExamples")}</h2>
            <div className="mt-3 space-y-6">
              {lesson.examples.map((ex, i) => {
                const steps = ex.steps.map((s) => ({ html: mathToHtml(tx(s)), mistake: s.mistake === true }));
                const figure = ex.figure ? (lang === "kz" ? ex.figure.kz : ex.figure.ru) : null;
                return (
                  <div key={i} data-example="true" className="card overflow-hidden p-0">
                    <div className="px-4 py-4">
                      <p className="text-sm text-muted">{t(lang, "lessonExampleN", { n: i + 1 })}</p>
                      <RichText as="p" html={html(ex.problem)} className="mt-1 block font-semibold leading-[1.6]" />
                      {figure && <RichText as="div" html={figure} className="fig mt-3 max-w-xs" />}
                      <div className="mt-3">
                        <StepSolver steps={steps} lang={lang} />
                      </div>
                      <p className="mt-4 flex flex-wrap items-center gap-2 font-semibold">
                        {t(lang, "lessonAnswer")}: <RichText html={html(ex.answer)} className="font-serif" />
                        <svg viewBox="0 0 40 28" className="h-6 w-9 text-good" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M3 15 L14 25 L37 3" />
                        </svg>
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {lesson.mistakes.length > 0 && (
            <section>
              <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "lessonMistakes")}</h2>
              <ul className="mt-3 space-y-2.5">
                {lesson.mistakes.map((m, i) => (
                  <li key={i} className="flex gap-3 leading-relaxed">
                    <span className="mt-[-2px] shrink-0 text-2xl leading-none font-bold text-bad" aria-hidden>
                      ✗
                    </span>
                    <RichText html={html(m)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <section id="selfcheck" className="card mt-8 scroll-mt-6 p-4 sm:p-5">
          <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "lessonSelfCheck")}</h2>
          <p className="mt-1 text-sm text-ink-soft">{t(lang, "lessonSelfCheckHint")}</p>
          {selfCheckView ? (
            <Quiz view={selfCheckView} lang={lang} embedded />
          ) : me ? null : (
            <p className="mt-4 text-sm">
              <Link href={`/login?next=/course/${topic}`} className="font-semibold underline underline-offset-4">
                {t(lang, "lessonSelfCheckLogin")}
              </Link>
            </p>
          )}
        </section>

        <section id="practice" className="card mt-8 scroll-mt-6 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "lessonPractice")}</h2>
            <MasteryChip mastery={cur.mastery} lang={lang} />
          </div>
          <p className="mt-1 text-sm text-ink-soft">{t(lang, "lessonPracticeHint")}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {!read && cur.status === "new" && (
              <form action={markRead}>
                <input type="hidden" name="topicId" value={topic} />
                <button className="btn btn-quiet w-full">{t(lang, "lessonMarkRead")}</button>
              </form>
            )}
            <form action={startAttempt} className="sm:flex-1">
              <input type="hidden" name="mode" value="topic" />
              <input type="hidden" name="topicId" value={topic} />
              <button className="btn btn-primary w-full">{t(lang, "lessonPracticeCta")}</button>
            </form>
          </div>
        </section>

        <nav className="mt-6 grid grid-cols-2 gap-3 text-sm">
          {prev ? (
            <Link href={`/course/${prev.topicId}`} className="rounded-xl border border-rule p-3 hover:border-ink-soft">
              <span className="block text-muted">‹ {t(lang, "prevLesson")}</span>
              <span className="mt-0.5 block font-semibold">{prev.name}</span>
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={`/course/${next.topicId}`} className="rounded-xl border border-rule p-3 text-right hover:border-ink-soft">
              <span className="block text-muted">{t(lang, "nextLesson")} ›</span>
              <span className="mt-0.5 block font-semibold">{next.name}</span>
            </Link>
          )}
        </nav>
      </main>
    </>
  );
}

async function getSelfCheckView(userId: string, topic: string, ids: string[], lang: "kz" | "ru") {
  if (!ids.length) return null;
  const attemptId = await getSelfCheckAttempt(userId, topic, ids);
  return attemptId ? getAttemptView(attemptId, userId, lang) : null;
}
