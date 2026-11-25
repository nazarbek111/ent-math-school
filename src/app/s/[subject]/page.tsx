import { notFound } from "next/navigation";
import { startAttempt } from "@/app/actions";
import { Header } from "@/components/header";
import { IconTimer } from "@/components/icons";
import { MasteryChip } from "@/components/mastery-chip";
import { t } from "@/lib/i18n";
import { getSubject, getTopicsOverview } from "@/lib/practice";
import { getUserId, getLang } from "@/lib/request-context";
import { subjectAccent } from "@/lib/subject-style";

export default async function SubjectPage(props: PageProps<"/s/[subject]">) {
  const { subject: subjectId } = await props.params;
  const lang = await getLang();
  const subject = await getSubject(subjectId, lang);
  if (!subject) notFound();

  const topics = await getTopicsOverview(await getUserId(), subject.id, lang);
  const sections = [...new Set(topics.map((tp) => tp.section))];
  const accent = subjectAccent(subject.id);

  return (
    <>
      <Header lang={lang} back="/" path={`/s/${subject.id}`} />
      <main className="mx-auto max-w-2xl px-4">
        <div className={`mt-2 h-1.5 w-16 rounded-full ${accent.bar}`} aria-hidden />
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{subject.name}</h1>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:flex">
          <form action={startAttempt}>
            <input type="hidden" name="mode" value="mixed" />
            <input type="hidden" name="subjectId" value={subject.id} />
            <button className="btn btn-primary w-full">{t(lang, "practiceMixed")}</button>
          </form>
          <form action={startAttempt}>
            <input type="hidden" name="mode" value="exam" />
            <input type="hidden" name="subjectId" value={subject.id} />
            <button className="btn btn-quiet w-full">
              <IconTimer className="h-5 w-5" />
              {t(lang, "toolExam")}
            </button>
          </form>
        </div>

        {sections.map((section) => (
          <section key={section} className="mt-8">
            <h2 className={`text-sm font-semibold ${accent.text}`}>{section}</h2>
            <ul className="card mt-2 divide-y divide-rule">
              {topics
                .filter((tp) => tp.section === section)
                .map((tp) => (
                  <li key={tp.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">{tp.name}</div>
                      <div className="mt-1 flex items-center gap-2 text-sm text-muted">
                        <MasteryChip mastery={tp.mastery} lang={lang} />
                        <span>
                          {tp.mastery.answered}/{tp.mastery.total}
                        </span>
                      </div>
                    </div>
                    <form action={startAttempt}>
                      <input type="hidden" name="mode" value="topic" />
                      <input type="hidden" name="topicId" value={tp.id} />
                      <button className="btn btn-quiet min-h-11 px-4 text-sm" disabled={tp.mastery.total === 0}>
                        {t(lang, "practiceTopic")}
                      </button>
                    </form>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </main>
    </>
  );
}
