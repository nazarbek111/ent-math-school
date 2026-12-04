"use client";

import Link from "next/link";
import { useState } from "react";
import { answerFormulaQuizAction, startFormulaQuizAction } from "@/app/formula-actions";
import { t, type Lang } from "@/lib/i18n";
import type { QuizView } from "@/lib/formula-trainer";

type Question = QuizView["questions"][number];

/**
 * Мини-тест «выбери верную формулу». Вариант — номер; верный ответ приходит только после выбора этого вопроса.
 */
export function FormulaQuiz({ view, lang }: { view: QuizView; lang: Lang }) {
  const [questions, setQuestions] = useState<Question[]>(view.questions);
  const firstOpen = questions.findIndex((q) => !q.feedback);
  const [index, setIndex] = useState(firstOpen === -1 ? questions.length - 1 : firstOpen);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Итог показываем по кнопке «Итог» на последнем вопросе, а не сразу: иначе вердикт последнего ответа не виден
  const [summary, setSummary] = useState(() => questions.every((q) => q.feedback));

  const correct = questions.filter((q) => q.feedback?.correct).length;
  const isLast = index === questions.length - 1;
  const q = questions[index]!;
  const fb = q.feedback;

  async function pick(optionIndex: number) {
    if (fb || pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await answerFormulaQuizAction(view.id, q.index, optionIndex);
      if (!res.ok) {
        if (res.error === "rate_limited") setError(t(lang, "errorRate"));
        else if (res.error === "already_answered") window.location.reload();
        else setError(t(lang, "errorGeneric"));
        return;
      }
      setQuestions((list) =>
        list.map((x) =>
          x.index === q.index ? { ...x, feedback: { chosen: optionIndex, correct: res.correct, correctText: res.correctText, example: res.example } } : x,
        ),
      );
    } catch {
      setError(t(lang, "errorGeneric"));
    } finally {
      setPending(false);
    }
  }

  if (summary) {
    return (
      <div className="card mt-6 p-5">
        <h1 className="font-serif text-2xl font-semibold">{t(lang, "formulaQuizTitle")}</h1>
        <p className="mt-2 text-lg font-semibold">{t(lang, "scoreOf", { c: correct, n: questions.length })}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <form action={startFormulaQuizAction}>
            <button className="btn btn-primary">{t(lang, "formulaQuizAgain")}</button>
          </form>
          <Link href="/formulas" className="btn btn-quiet">
            {t(lang, "formulaTrainBack")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex gap-1 pt-2" aria-hidden>
        {questions.map((x) => (
          <span key={x.index} className={`h-1.5 flex-1 rounded-full ${x.feedback ? (x.feedback.correct ? "bg-good" : "bg-bad") : x.index === index ? "bg-ink" : "bg-rule"}`} />
        ))}
      </div>
      <p className="mt-3 text-sm text-muted">
        {index + 1} / {questions.length}
      </p>
      <h1 className="mt-2 font-serif text-[1.3rem] leading-snug font-medium sm:text-2xl">{t(lang, "formulaQuizPrompt", { name: q.prompt })}</h1>
      <p className="mt-2 text-sm text-muted">{t(lang, "formulaQuizTitle")}</p>

      <ul className="mt-4 space-y-2.5">
        {q.options.map((o) => {
          const isSel = fb?.chosen === o.index;
          let cls = "border-rule bg-sheet hover:border-ink-soft";
          if (fb && fb.correct && isSel) cls = "border-good bg-good-tint";
          else if (fb && isSel) cls = "border-bad bg-bad-tint";
          else if (fb) cls = "border-rule bg-sheet opacity-60";
          return (
            <li key={o.index}>
              <button
                type="button"
                disabled={!!fb || pending}
                onClick={() => pick(o.index)}
                className={`flex min-h-14 w-full items-center rounded-xl border-[1.5px] px-4 py-3 text-left leading-snug transition-colors ${cls}`}
              >
                {o.text}
              </button>
            </li>
          );
        })}
      </ul>

      {fb && (
        <div className="card mt-4 p-4">
          <p className={`font-semibold ${fb.correct ? "text-good" : "text-bad"}`}>{fb.correct ? t(lang, "correct") : t(lang, "wrong")}</p>
          {!fb.correct && (
            <p className="mt-2">
              <span className="text-sm text-muted">{t(lang, "formulaQuizRight")}</span> <span className="font-serif text-lg">{fb.correctText}</span>
            </p>
          )}
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{fb.example}</p>
          <button
            type="button"
            onClick={() => (isLast ? setSummary(true) : setIndex((i) => i + 1))}
            className="btn btn-primary mt-4 w-full sm:w-auto"
          >
            {t(lang, isLast ? "formulaQuizFinish" : "formulaQuizNext")}
          </button>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
