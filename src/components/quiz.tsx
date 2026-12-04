"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { AttemptView, FeedbackView, QuestionView } from "@/lib/practice";
import { t, type Lang } from "@/lib/i18n";
import { AiExplain } from "./ai-explain";
import { MatchingInput } from "./matching-input";
import { ReportButton } from "./report-button";
import { SourceNote } from "./source-note";
import { RichText } from "./rich-text";
import { StepSolver } from "./step-solver";

type SubmitResponse = { ok: true; feedback: FeedbackView; finished: boolean } | { error: string };

function segmentClass(q: QuestionView, current: boolean) {
  if (q.feedback) {
    if (q.feedback.isCorrect) return "bg-good";
    return q.feedback.points > 0 ? "bg-pending" : "bg-bad";
  }
  return current ? "bg-ink" : "bg-rule";
}

export function Quiz({ view, lang, embedded = false }: { view: AttemptView; lang: Lang; embedded?: boolean }) {
  const [questions, setQuestions] = useState(view.questions);
  const firstOpen = questions.findIndex((q) => !q.feedback);
  const [index, setIndex] = useState(firstOpen === -1 ? questions.length - 1 : firstOpen);
  const [selected, setSelected] = useState<string[]>([]);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  const q = questions[index];
  const fb = q.feedback;
  const allDone = useMemo(() => questions.every((x) => x.feedback), [questions]);
  const isMatching = q.type === "matching";
  // Соответствие: все строки должны быть заполнены, иначе не проверяем
  const hasAnswer = isMatching ? q.left.length > 0 && Object.keys(pairs).length === q.left.length : selected.length > 0;

  function toggle(id: string) {
    if (fb) return;
    if (q.type === "single") setSelected([id]);
    else setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function check() {
    if (!hasAnswer || pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/attempts/${view.id}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isMatching ? { questionId: q.id, pairs } : { questionId: q.id, optionIds: selected }),
      });
      const data = (await res.json()) as SubmitResponse;
      if (res.status === 429) return setError(t(lang, "errorRate"));
      if (res.status === 402) return setError(t(lang, "planLimitHit"));
      if (!("ok" in data)) {
        // уже отвечен (например, вторая вкладка) — перезагружаем, чтобы показать сохранённый ответ
        if (res.status === 409) return window.location.reload();
        return setError(t(lang, "errorGeneric"));
      }
      setQuestions((list) => list.map((x, i) => (i === index ? { ...x, feedback: data.feedback } : x)));
      requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    } catch {
      setError(t(lang, "errorGeneric"));
    } finally {
      setPending(false);
    }
  }

  function next() {
    setSelected([]);
    setPairs({});
    setError(null);
    setIndex((i) => Math.min(i + 1, questions.length - 1));
    window.scrollTo({ top: 0 });
  }

  // Куда после последнего ответа: итог диагностики, план дня или обычный результат
  const finishHref = view.mode === "plan" ? "/plan?done=1" : `/result/${view.id}`;
  const verdict = fb ? (fb.isCorrect ? "correct" : fb.points > 0 ? "partly" : "wrong") : null;

  return (
    <div className="pb-28 sm:pb-8">
      <div className="flex gap-1 pt-2" aria-hidden>
        {questions.map((x, i) => (
          <span key={x.id} className={`h-1.5 flex-1 rounded-full ${segmentClass(x, i === index)}`} />
        ))}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3 text-sm text-muted">
        <span>{t(lang, "questionOf", { n: index + 1, total: questions.length })}</span>
        <span className="truncate text-right">{q.topicName}</span>
      </div>

      {q.figureSvg && <RichText as="div" html={q.figureSvg} className="fig mt-4 max-w-xs" />}
      {q.stimulusHtml && (
        <div className="card mt-4 p-4">
          <p className="text-sm text-muted">{t(lang, "stimulusLabel")}</p>
          <RichText as="p" html={q.stimulusHtml} className="mt-1 leading-relaxed whitespace-pre-line" />
        </div>
      )}
      <RichText
        as={embedded ? "h2" : "h1"}
        html={q.promptHtml}
        className="mt-4 block font-serif text-[1.3rem] leading-snug font-medium sm:text-2xl"
      />
      {q.promptFallback && <p className="mt-2 text-sm text-pending">{t(lang, "translationMissing")}</p>}
      <p className="mt-2 text-sm text-muted">{t(lang, isMatching ? "chooseMatch" : q.type === "single" ? "chooseOne" : "chooseMany")}</p>

      {isMatching && (
        <MatchingInput
          left={q.left}
          right={q.right}
          value={fb ? fb.selectedPairs : pairs}
          onChange={setPairs}
          disabled={!!fb}
          feedback={fb ? { selectedPairs: fb.selectedPairs, correctPairs: fb.correctPairs } : null}
          lang={lang}
        />
      )}

      {/* role группы — на обёртке: список остаётся списком (axe: listitem) */}
      <div role={q.type === "single" ? "radiogroup" : "group"} className={`mt-4 ${isMatching ? "hidden" : ""}`}>
      <ul className="space-y-2.5">
        {q.options.map((o) => {
          const isSel = fb ? fb.selectedIds.includes(o.id) : selected.includes(o.id);
          const isRight = fb?.correctIds.includes(o.id);
          let cls = "border-rule bg-sheet hover:border-ink-soft";
          if (!fb && isSel) cls = "border-ink bg-sheet ring-1 ring-ink";
          if (fb && isRight) cls = "border-good bg-good-tint";
          if (fb && isSel && !isRight) cls = "border-bad bg-bad-tint";
          if (fb && !isSel && !isRight) cls = "border-rule bg-sheet opacity-60";
          return (
            <li key={o.id}>
              <button
                data-option-id={o.id}
                aria-label={o.text}
                type="button"
                role={q.type === "single" ? "radio" : "checkbox"}
                aria-checked={isSel}
                disabled={!!fb}
                onClick={() => toggle(o.id)}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left transition-colors ${cls}`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center border-[1.5px] ${
                    q.type === "single" ? "rounded-full" : "rounded-[5px]"
                  } ${isSel ? "border-ink bg-ink" : "border-ink-soft"}`}
                  aria-hidden
                >
                  {isSel && <span className={`bg-sheet ${q.type === "single" ? "h-2 w-2 rounded-full" : "h-2.5 w-2.5 rounded-[2px]"}`} />}
                </span>
                <RichText html={o.textHtml} className="flex-1" />
                {fb && isRight && <span className="text-sm font-semibold text-good">✓</span>}
                {fb && isSel && !isRight && <span className="text-sm font-semibold text-bad">✕</span>}
              </button>
            </li>
          );
        })}
      </ul>
      </div>

      {fb && verdict && (
        <div ref={feedbackRef} className="mt-6 rounded-xl border border-rule bg-sheet p-4" aria-live="polite">
          <div className="flex items-baseline justify-between gap-3">
            <span
              className={`text-lg font-semibold ${verdict === "correct" ? "text-good" : verdict === "partly" ? "text-pending" : "text-bad"}`}
            >
              {t(lang, verdict)}
            </span>
            <span className="text-sm text-muted">
              {fb.points} / {fb.maxPoints} {t(lang, "points")}
            </span>
          </div>
          <RichText as="p" html={fb.explanationHtml} className="mt-3 block max-w-[65ch] leading-relaxed" />
          {fb.steps.length > 0 && (
            <div className="mt-4">
              <StepSolver steps={fb.steps} lang={lang} />
            </div>
          )}
          {fb.explanationFallback && <p className="mt-2 text-sm text-pending">{t(lang, "translationMissing")}</p>}
          {verdict !== "correct" && !isMatching && (
            <AiExplain key={`ai-${q.id}`} attemptId={view.id} questionId={q.id} topicId={q.topicId} lang={lang} />
          )}
          <SourceNote source={fb.source} lang={lang} />
          <ReportButton key={q.id} questionId={q.id} lang={lang} />
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
          {error}
        </p>
      )}

      <div
        className={
          embedded
            ? "mt-4"
            : "fixed inset-x-0 bottom-0 border-t border-rule bg-paper/95 px-4 py-3 backdrop-blur sm:static sm:mt-6 sm:border-0 sm:bg-transparent sm:p-0"
        }
      >
        <div className="mx-auto max-w-2xl">
          {!fb ? (
            <button className="btn btn-primary w-full" onClick={check} disabled={!hasAnswer || pending}>
              {t(lang, "check")}
            </button>
          ) : allDone ? (
            <Link href={finishHref} className="btn btn-primary w-full">
              {t(lang, view.mode === "plan" ? "finishPlanDay" : "finish")}
            </Link>
          ) : (
            <button className="btn btn-primary w-full" onClick={next}>
              {t(lang, "next")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
