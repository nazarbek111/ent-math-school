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
            <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{sub.name}</h1>
            <div className="mt-3 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule" aria-hidden>
                <div className="h-full rounded-full bg-good" style={{ width: `${(sub.done / Math.max(sub.total, 1)) * 100}%` }} />
              </div>
              <span className="shrink-0 text-sm text-ink-soft tabular-nums">{t(lang, "courseProgress", { done: sub.done, total: sub.total })}</span>
            </div>

            {/* Путь по урокам: уроки идут по порядку, поэтому линия и узлы */}
            {sub.sections.map((sec) => (
              <section key={sec.name} className="mt-8">
                <h2 className="font-serif text-xl font-semibold">{sec.name}</h2>
                <ol className="relative mt-3">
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
                        <Link href={`/course/${l.topicId}`} className="-mx-2 block rounded-xl px-2 py-3 hover:bg-sheet">
                          <span className="block font-semibold">{l.name}</span>
                          <span className="mt-0.5 block text-sm text-muted">
                            <span className={st.text}>{t(lang, st.key)}</span>
                            {", "}
                            {t(lang, "lessonMeta", { min: l.minutes, n: l.mastery.total })}
                            {l.mastery.accuracy !== null && `, ${t(lang, "accuracy")} ${Math.round(l.mastery.accuracy * 100)}%`}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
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
