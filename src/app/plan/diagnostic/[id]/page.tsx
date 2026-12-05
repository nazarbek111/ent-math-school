import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExamRunner } from "@/components/exam-runner";
import { Header } from "@/components/header";
import { ReportButton } from "@/components/report-button";
import { RichText } from "@/components/rich-text";
import { P_POINTS, plural, t, type DictKey, type Lang } from "@/lib/i18n";
import { getAttemptView, type QuestionView } from "@/lib/practice";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { diagnosticResult } from "@/lib/study-plan";

const BAND_STYLE = {
  unknown: "bg-rule text-muted",
  weak: "bg-bad-tint text-bad",
  mid: "bg-pending-tint text-pending",
  strong: "bg-good-tint text-good",
} as const;

function bandLabel(band: keyof typeof BAND_STYLE, lang: Lang): string {
  const key: DictKey = band === "unknown" ? "levelNew" : band === "weak" ? "levelWeak" : band === "mid" ? "levelOk" : "levelStrong";
  return t(lang, key);
}

/** Ответ ученика и верный ответ текстом. Для соответствия — пары «левая → правая». */
/** HTML ответа (формулы уже отрендерены); noAnswer — обычный текст, экранировать нечего. */
function answerText(q: QuestionView, ids: string[], pairs: Record<string, string>, lang: Lang): string {
  const pairList = Object.entries(pairs);
  if (q.type === "matching") {
    if (!pairList.length) return t(lang, "noAnswer");
    return pairList
      .map(([l, r]) => `${q.left.find((o) => o.id === l)?.textHtml ?? ""} → ${q.right.find((o) => o.id === r)?.textHtml ?? ""}`)
      .join("; ");
  }
  if (!ids.length) return t(lang, "noAnswer");
  return q.options.filter((o) => ids.includes(o.id)).map((o) => o.textHtml).join("; ");
}

export default async function DiagnosticPage(props: PageProps<"/plan/diagnostic/[id]">) {
  const { id } = await props.params;
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login?next=plan");
  const view = await getAttemptView(id, me.id, lang);
  if (!view || view.mode !== "diagnostic") notFound();

  // Пока тест идёт — только вопросы: ни верно/неверно, ни разборов (как у пробника)
  if (!view.finished) {
    return (
      <>
        <Header lang={lang} back="/plan" path={`/plan/diagnostic/${id}`} />
        <main className="mx-auto max-w-3xl px-4">
          <ExamRunner view={view} lang={lang} serverNow={Date.now()} doneHref={`/plan/diagnostic/${id}`} />
        </main>
      </>
    );
  }

  const res = await diagnosticResult(me.id, id);
  if (!res || !res.finished) notFound();

  return (
    <>
      <Header lang={lang} back="/plan" path={`/plan/diagnostic/${id}`} />
      <main className="mx-auto max-w-2xl px-4 pb-24">
        <h1 className="mt-6 font-serif text-2xl font-medium">{t(lang, "planDiagResultTitle")}</h1>
        <section className="card mt-6 p-5">
          <p className="text-3xl font-semibold tabular-nums">
            {res.score} <span className="text-base font-normal text-muted">/ {res.max} {plural(lang, res.max, P_POINTS)}</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t(lang, "planDiagResultText", { score: res.score, max: res.max })}</p>
        </section>

        <section className="card mt-6 p-5" aria-labelledby="map-title">
          <h2 id="map-title" className="font-serif text-lg font-medium">{t(lang, "planSectionsTitle")}</h2>
          <ul className="mt-3 divide-y divide-rule">
            {res.sections.map((s) => (
              <li key={s.sectionRu} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate">{lang === "kz" ? s.sectionKz : s.sectionRu}</span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums text-muted">
                  <span>
                    {s.correct}/{s.total}
                  </span>
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${BAND_STYLE[s.band]}`}>{bandLabel(s.band, lang)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card mt-6 p-5" aria-labelledby="weak-title">
          <h2 id="weak-title" className="font-serif text-lg font-medium">{t(lang, "planWeakTitle")}</h2>
          {res.weak.length ? (
            <ul className="mt-3 space-y-2">
              {res.weak.map((w) => (
                <li key={w.topicId} className="text-sm">
                  {lang === "kz" ? w.nameKz : w.nameRu}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{t(lang, "planWeakEmpty")}</p>
          )}
        </section>

        <section className="mt-8" aria-labelledby="review-title">
          <h2 id="review-title" className="font-serif text-xl font-semibold">{t(lang, "planDiagReviewTitle")}</h2>
          <ol className="mt-3 space-y-3">
            {view.questions.map((q, i) => {
              const fb = q.feedback;
              if (!fb) return null;
              return (
                <li key={q.id} className="card p-4">
                  <div className="text-sm text-muted">{i + 1}. {q.topicName}</div>
                  <RichText as="div" html={q.promptHtml} className="mt-1 font-serif font-medium" />
                  <div className={`mt-2 text-sm font-semibold ${fb.isCorrect ? "text-good" : "text-bad"}`}>
                    {t(lang, fb.isCorrect ? "correct" : "wrong")}
                  </div>
                  <div className="mt-1 text-sm">
                    <span className="text-muted">{t(lang, "yourAnswer")}: </span>
                    <RichText html={answerText(q, fb.selectedIds, fb.selectedPairs, lang)} />
                  </div>
                  {!fb.isCorrect && (
                    <div className="text-sm">
                      <span className="text-muted">{t(lang, "rightAnswer")}: </span>
                      <RichText html={answerText(q, fb.correctIds, fb.correctPairs, lang)} className="font-medium text-good" />
                    </div>
                  )}
                  <RichText as="p" html={fb.explanationHtml} className="mt-2 text-sm leading-relaxed text-ink-soft" />
                  {fb.source.legalRef && <p className="mt-2 text-sm font-medium text-law">{fb.source.legalRef}</p>}
                  <ReportButton questionId={q.id} lang={lang} />
                </li>
              );
            })}
          </ol>
        </section>

        <Link href="/plan" className="btn btn-primary mt-8 w-full">
          {t(lang, "planNav")}
        </Link>
      </main>
    </>
  );
}
