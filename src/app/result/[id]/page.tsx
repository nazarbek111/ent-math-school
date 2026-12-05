import Link from "next/link";
import { notFound } from "next/navigation";
import { startAttempt } from "@/app/actions";
import { Header } from "@/components/header";
import { Mascot } from "@/components/mascot";
import { ReportButton } from "@/components/report-button";
import { t } from "@/lib/i18n";
import { getAttemptResult } from "@/lib/practice";
import { getUserId, getLang } from "@/lib/request-context";
import { subjectAccent } from "@/lib/subject-style";
import { RichText } from "@/components/rich-text";

function duration(ms: number) {
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default async function ResultPage(props: PageProps<"/result/[id]">) {
  const { id } = await props.params;
  const { late } = await props.searchParams;
  const lang = await getLang();
  const userId = await getUserId();
  const r = userId ? await getAttemptResult(id, userId, lang) : null;
  if (!r) notFound();

  const isExam = r.view.mode === "exam";
  const back = isExam ? "/exam" : r.view.subjectId ? `/s/${r.view.subjectId}` : "/";
  const pct = r.maxPoints ? Math.round((r.points / r.maxPoints) * 100) : 0;
  const accent = subjectAccent(r.view.subjectId);
  const verdictColor = pct >= 80 ? "text-good" : pct >= 50 ? "text-pending" : "text-bad";

  return (
    <>
      <Header lang={lang} back={back} path={`/result/${id}`} />
      <main className="mx-auto max-w-3xl px-4">
        <h1 className="mt-3 font-serif text-3xl font-semibold">{isExam ? t(lang, "examTitle") : t(lang, "resultTitle")}</h1>

        {late && <p className="mt-3 rounded-lg bg-pending-tint px-3 py-2 text-sm text-pending">{t(lang, "examLate")}</p>}

        <div className="rise card relative mt-4 overflow-hidden p-5">
          <span className="absolute top-3 right-3">
            <Mascot mood={pct >= 80 ? "happy" : pct >= 50 ? "idle" : "sad"} size={56} />
          </span>
          <div className="flex items-end gap-4 pr-16">
            <div className="font-serif text-6xl leading-none font-semibold tabular-nums">
              {r.points}
              <span className="text-2xl text-muted"> / {r.maxPoints}</span>
            </div>
            <div className={`font-serif text-3xl font-bold tabular-nums ${verdictColor}`}>{pct}%</div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-rule" aria-hidden>
            <div className="h-full rounded-full bg-law transition-[width] duration-1000" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
            <span>{t(lang, "resultLine", { pct, c: r.correctCount, n: r.total })}</span>
            {isExam && r.unanswered > 0 && <span>{t(lang, "unansweredCount", { n: r.unanswered })}</span>}
            {isExam && r.durationMs !== null && <span>{t(lang, "timeSpent", { t: duration(r.durationMs) })}</span>}
          </div>
        </div>

        {r.byTopic.length > 1 && (
          <section className="mt-6">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "byTopic")}</h2>
            <ul className="mt-3 space-y-3">
              {r.byTopic.map((tp) => {
                const p = tp.correct / tp.total;
                return (
                  <li key={tp.name}>
                    <div className="flex justify-between gap-3 text-sm">
                      <span>{tp.name}</span>
                      <span className="tabular-nums text-muted">
                        {tp.correct}/{tp.total}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden>
                      <div
                        className={`h-full ${p >= 0.85 ? "bg-good" : p >= 0.6 ? "bg-pending" : "bg-bad"}`}
                        style={{ width: `${p * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <h2 className="font-serif text-xl font-semibold">{t(lang, "mistakes")}</h2>
          {r.mistakes.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t(lang, "noMistakes")}</p>
          ) : (
            <>
              <p className="mt-2 text-sm text-ink-soft">{t(lang, "mistakesGoToReview")}</p>
              <ul className="mt-3 space-y-3">
                {r.mistakes.map((q) => {
                  const fb = q.feedback!;
                  const html = (ids: string[]) =>
                    q.options
                      .filter((o) => ids.includes(o.id))
                      .map((o) => o.textHtml)
                      .join("; ");
                  return (
                    <li key={q.id} className="card p-4">
                      <RichText as="div" html={q.promptHtml} className="font-serif font-medium" />
                      <div className="mt-2 text-sm">
                        <span className="text-muted">{t(lang, "yourAnswer")}: </span>
                        {fb.selectedIds.length ? <RichText html={html(fb.selectedIds)} className="text-bad" /> : <span className="text-bad">{t(lang, "noAnswer")}</span>}
                      </div>
                      <div className="text-sm">
                        <span className="text-muted">{t(lang, "rightAnswer")}: </span>
                        <RichText html={html(fb.correctIds)} className="font-medium text-good" />
                      </div>
                      <RichText as="p" html={fb.explanationHtml} className="mt-2 block text-sm leading-relaxed text-ink-soft" />
                      {fb.source.legalRef && <p className="mt-2 text-sm font-medium text-law">{fb.source.legalRef}</p>}
                      <ReportButton questionId={q.id} lang={lang} />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          {r.view.topicId && (
            <form action={startAttempt} className="sm:flex-1">
              <input type="hidden" name="mode" value="topic" />
              <input type="hidden" name="topicId" value={r.view.topicId} />
              <button className="btn btn-primary w-full">{t(lang, "again")}</button>
            </form>
          )}
          {isExam && r.view.subjectId && (
            <form action={startAttempt} className="sm:flex-1">
              <input type="hidden" name="mode" value="exam" />
              <input type="hidden" name="subjectId" value={r.view.subjectId} />
              <button className="btn btn-primary w-full">{t(lang, "examStart")}</button>
            </form>
          )}
          <Link href="/" className="btn btn-quiet sm:flex-1">
            {t(lang, "home")}
          </Link>
        </div>
      </main>
    </>
  );
}
