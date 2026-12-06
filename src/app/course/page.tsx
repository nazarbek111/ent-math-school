import Link from "next/link";
import { Header } from "@/components/header";
import { IconFormula, IconTimer } from "@/components/icons";
import { t, type DictKey } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { getCourse, type LessonStatus } from "@/lib/school";
import { parseTabSubject, SubjectSwitch } from "@/components/subject-switch";

const STATUS: Record<LessonStatus, { key: DictKey; node: string; text: string }> = {
  new: { key: "statusNew", node: "border-2 border-rule bg-sheet", text: "text-muted" },
  read: { key: "statusRead", node: "border-2 border-law bg-sheet", text: "text-law" },
  practice: { key: "statusPractice", node: "border-2 border-law bg-law-tint", text: "text-law" },
  done: { key: "statusDone", node: "bg-good", text: "text-good" },
};

export default async function CoursePage(props: PageProps<"/course">) {
  const { subject } = await props.searchParams;
  const subj = parseTabSubject(subject);
  const lang = await getLang();
  const me = await getCurrentUser();
  const course = (await getCourse(me?.id ?? null, lang)).filter((c) => c.id === subj);

  return (
    <>
      <Header lang={lang} path="/course" />
      <main className="mx-auto max-w-3xl px-4">
        <SubjectSwitch lang={lang} active={subj} basePath="/course" />
        {course.map((sub) => (
          <div key={sub.id}>
            <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{sub.name}</h1>
            <div className="rise mt-3 flex items-center gap-3" style={{ animationDelay: "60ms" }}>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule" aria-hidden>
                <div className="h-full rounded-full bg-good" style={{ width: `${(sub.done / Math.max(sub.total, 1)) * 100}%` }} />
              </div>
              <span className="shrink-0 text-sm text-ink-soft tabular-nums">{t(lang, "courseProgress", { done: sub.done, total: sub.total })}</span>
            </div>

            {/* Путь по урокам: уроки идут по порядку, поэтому линия и узлы */}
            {/* Разделы — раскрывающиеся блоки, как в «Что в курсе» на витрине. Открыт первый раздел с непройденными уроками. */}
            {sub.sections.map((sec, si) => {
              const secDone = sec.lessons.filter((l) => l.status === "done").length;
              const openIdx = sub.sections.findIndex((x) => x.lessons.some((l) => l.status !== "done"));
              return (
              <details key={sec.name} open={si === (openIdx < 0 ? 0 : openIdx)} className="rise group mt-6 rounded-2xl border border-rule bg-sheet" style={{ animationDelay: `${120 + si * 60}ms` }}>
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                  <span className="font-serif text-xl font-bold tracking-tight">{sec.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full bg-law-tint px-2.5 py-0.5 text-xs font-semibold text-law tabular-nums">
                      {secDone}/{sec.lessons.length}
                    </span>
                    <span className="text-xl text-muted transition-transform group-open:rotate-45" aria-hidden>+</span>
                  </span>
                </summary>
                <ol className="relative px-4 pb-3">
                  {sec.lessons.map((l, i) => {
                    const st = STATUS[l.status];
                    const last = i === sec.lessons.length - 1;
                    return (
                      <li key={l.topicId} className="relative pl-10">
                        {!last && <span className="absolute top-7 bottom-0 left-[11px] w-0.5 bg-rule" aria-hidden />}
                        <span className={`absolute top-4 left-0 grid h-6 w-6 place-items-center rounded-full ${st.node}`} aria-hidden>
                          {l.status === "done" && (
                            <svg viewBox="0 0 20 20" className="h-4 w-4 text-on-ink" fill="none" stroke="currentColor" strokeWidth="2.6">
                              <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                        <div className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-sheet">
                          <Link href={`/course/${l.topicId}`} className="block min-w-0 flex-1 rounded-lg py-1">
                            <span className="block font-semibold">{l.name}</span>
                            <span className="mt-0.5 block text-sm text-muted">
                              <span className={st.text}>{t(lang, st.key)}</span>
                              {", "}
                              {t(lang, "lessonMeta", { min: l.minutes, n: l.mastery.total })}
                              {l.mastery.accuracy !== null && `, ${t(lang, "accuracy")} ${Math.round(l.mastery.accuracy * 100)}%`}
                            </span>
                          </Link>
                          {/* CTA справа: по статусу — начать, продолжить или повторить */}
                          <Link
                            href={`/course/${l.topicId}`}
                            className={`inline-flex min-h-10 shrink-0 items-center rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                              l.status === "done" ? "border border-law text-law hover:bg-law-tint" : "bg-law text-on-accent hover:brightness-110"
                            }`}
                          >
                            {t(lang, l.status === "new" ? "lessonCtaStart" : l.status === "done" ? "lessonCtaRepeat" : "lessonCtaContinue")}
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </details>
              );
            })}
          </div>
        ))}

        <section className="mt-10 grid gap-3 sm:grid-cols-2">
          <Link href="/formulas" className="card flex items-center gap-3 p-4 hover:border-ink-soft">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-law-tint text-law">
              <IconFormula className="h-6 w-6" />
            </span>
            <span>
              <span className="block font-semibold">{t(lang, "navGlossary")}</span>
              <span className="block text-sm text-muted">{t(lang, "toolGlossaryHint")}</span>
            </span>
          </Link>
          <Link href="/exam" className="card flex items-center gap-3 p-4 hover:border-ink-soft">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-paper text-ink">
              <IconTimer className="h-6 w-6" />
            </span>
            <span>
              <span className="block font-semibold">{t(lang, "toolExam")}</span>
              <span className="block text-sm text-muted">{t(lang, "toolExamHint")}</span>
            </span>
          </Link>
        </section>
      </main>
    </>
  );
}
