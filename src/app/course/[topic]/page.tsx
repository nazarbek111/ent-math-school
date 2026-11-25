import Link from "next/link";
import { notFound } from "next/navigation";
import { startAttempt } from "@/app/actions";
import { markRead } from "@/app/school-actions";
import { Header } from "@/components/header";
import { MasteryChip } from "@/components/mastery-chip";
import { t } from "@/lib/i18n";
import { formulas, getLesson } from "@/lib/reference-data";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { getCourse, isLessonRead } from "@/lib/school";
import { RichText } from "@/components/rich-text";
import { mathToHtml } from "@/lib/math";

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
  const tx = (b: { ru: string; kz: string }) => b[lang];
  const lessonFormulas = lesson.formulas.map((id) => formulas.terms.find((f) => f.id === id)!).filter(Boolean);

  return (
    <>
      <Header lang={lang} back="/course" path={`/course/${topic}`} title={t(lang, "navCourse")} />
      <main className="mx-auto max-w-3xl px-4">
        <p className="mt-3 text-sm text-muted">{cur.section}</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">{cur.name}</h1>
        <p className="mt-2 text-ink-soft">{t(lang, "lessonMeta", { min: cur.minutes, n: cur.mastery.total })}</p>

        <article className="mt-6 space-y-8">
          <section>
            <h2 className="font-serif text-xl font-semibold">{t(lang, "lessonTheory")}</h2>
            <div className="mt-3 space-y-3 text-[1.05rem] leading-[1.75]">
              {lesson.theory.map((p, i) => (
                <p key={i} className="max-w-[68ch]">
                  <RichText html={mathToHtml(tx(p))} />
                </p>
              ))}
            </div>
          </section>

          {lessonFormulas.length > 0 && (
            <section>
              <h2 className="font-serif text-xl font-semibold">{t(lang, "lessonFormulas")}</h2>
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

          {/* Разобранный пример — как решение в тетради */}
          <section>
            <h2 className="font-serif text-xl font-semibold">{t(lang, "lessonExample")}</h2>
            <div className="graph-paper notebook-margin mt-3 overflow-hidden rounded-2xl border border-rule">
              <div className="py-4 pr-4 pl-16">
                <RichText as="p" html={mathToHtml(tx(lesson.example.problem))} className="block font-semibold leading-[1.6]" />
                <ol className="mt-3 space-y-2 font-serif leading-[1.6]">
                  {lesson.example.steps.map((st, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -left-10 w-6 text-right text-sm text-muted tabular-nums">{i + 1}</span>
                      <RichText html={mathToHtml(tx(st))} />
                    </li>
                  ))}
                </ol>
                <p className="mt-4 flex flex-wrap items-center gap-2 font-semibold">
                  {t(lang, "lessonAnswer")}: <RichText html={mathToHtml(tx(lesson.example.answer))} className="font-serif" />
                  <svg viewBox="0 0 40 28" className="h-6 w-9 text-pen" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M3 15 L14 25 L37 3" />
                  </svg>
                </p>
              </div>
            </div>
          </section>

          {lesson.mistakes.length > 0 && (
            <section>
              <h2 className="font-serif text-xl font-semibold">{t(lang, "lessonMistakes")}</h2>
              <ul className="mt-3 space-y-2.5">
                {lesson.mistakes.map((m, i) => (
                  <li key={i} className="flex gap-3 leading-relaxed">
                    <span className="pen-note mt-[-2px] shrink-0 text-2xl leading-none" aria-hidden>
                      ✗
                    </span>
                    <span>
                      <RichText html={mathToHtml(tx(m))} />
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>

        <section id="practice" className="card mt-8 scroll-mt-6 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "lessonPractice")}</h2>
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
