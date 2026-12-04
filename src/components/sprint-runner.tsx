"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { answerSprintAction } from "@/app/sprint-actions";
import { MatchingInput } from "@/components/matching-input";
import { RichText } from "@/components/rich-text";
import { t, type Lang } from "@/lib/i18n";
import type { SprintStudentView, SprintTaskView } from "@/lib/sprint";
import { formatCountdown } from "@/lib/sprint-rules";

/**
 * Пятиминутка для ученика. Пока идёт — только «ответ принят», без верно/неверно.
 * Когда закончилась — итог, верные ответы и разбор (их присылает сервер только после конца).
 */
export function SprintRunner({ view, lang }: { view: SprintStudentView; lang: Lang }) {
  const router = useRouter();
  const [offset] = useState(() => view.serverNow - Date.now());
  const [clock, setClock] = useState(() => Date.now());
  const [tasks, setTasks] = useState<SprintTaskView[]>(view.tasks);
  const [index, setIndex] = useState(() => {
    const open = view.tasks.findIndex((x) => !x.answered);
    return open === -1 ? Math.max(view.tasks.length - 1, 0) : open;
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const end = Math.min(view.endsAt, view.endedAt ?? view.endsAt);
  const remaining = end - (clock + offset);
  const ended = !view.active || remaining <= 0;

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  // Время вышло — перезагружаем страницу: сервер покажет итог и разбор
  useEffect(() => {
    if (view.active && remaining <= 0) router.refresh();
  }, [view.active, remaining, router]);

  if (ended) return <Results view={view} lang={lang} />;

  const task = tasks[index];
  const answeredCount = tasks.filter((x) => x.answered).length;

  async function send() {
    if (!task || pending) return;
    setPending(true);
    setError(null);
    const answer = task.type === "matching" ? { pairs } : { optionIds: selected };
    try {
      const res = await answerSprintAction(view.id, task.id, answer);
      if (!res.ok) {
        if (res.error === "ended" || res.error === "already_answered" || res.error === "not_found" || res.error === "forbidden" || res.error === "plan_required") {
          router.refresh();
          return;
        }
        setError(res.error === "rate_limited" ? t(lang, "errorRate") : t(lang, "errorGeneric"));
        return;
      }
      setTasks((list) =>
        list.map((x) => (x.id === task.id ? { ...x, answered: true, selectedIds: task.type === "matching" ? [] : selected, selectedPairs: pairs } : x)),
      );
    } catch {
      setError(t(lang, "errorGeneric"));
    } finally {
      setPending(false);
    }
  }

  function toggle(id: string) {
    if (!task) return;
    if (task.type === "single") setSelected([id]);
    else setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  const hasAnswer = task ? (task.type === "matching" ? task.left.length > 0 && Object.keys(pairs).length === task.left.length : selected.length > 0) : false;

  return (
    <div className="pb-28 sm:pb-8">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold tabular-nums">{t(lang, "sprintTimeLeft", { time: formatCountdown(remaining) })}</span>
        <span className="text-sm text-muted">{t(lang, "sprintAnsweredOf", { n: answeredCount, total: tasks.length })}</span>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden>
        {tasks.map((x) => (
          <span key={x.id} className={`h-1.5 flex-1 rounded-full ${x.answered ? "bg-ink" : "bg-rule"}`} />
        ))}
      </div>

      {task && (
        <>
          <p className="mt-4 text-sm text-muted">{t(lang, "sprintTaskOf", { n: task.n, total: tasks.length })}</p>
          {task.stimulus && (
            <div className="card mt-3 p-4">
              <p className="text-sm text-muted">{t(lang, "stimulusLabel")}</p>
              <p className="mt-1 leading-relaxed whitespace-pre-line">{task.stimulus}</p>
            </div>
          )}
          <RichText as="h1" html={task.promptHtml} className="mt-3 font-serif text-[1.3rem] leading-snug font-medium sm:text-2xl" />

          {task.answered ? (
            <div className="card mt-5 p-4">
              <p className="font-semibold">{t(lang, "sprintAccepted")}</p>
              {index < tasks.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    // Выбор предыдущего задания не переносим: id вариантов чужие, сервер отклонит ответ
                    setSelected([]);
                    setPairs({});
                    setIndex((i) => i + 1);
                  }}
                  className="btn btn-primary mt-4 w-full sm:w-auto"
                >
                  {t(lang, "sprintNext")}
                </button>
              ) : (
                <p className="mt-3 text-sm text-ink-soft">{t(lang, "sprintDone")}</p>
              )}
            </div>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">{t(lang, task.type === "matching" ? "chooseMatch" : task.type === "single" ? "chooseOne" : "chooseMany")}</p>
              {task.type === "matching" ? (
                <div className="mt-4">
                  <MatchingInput left={task.left} right={task.right} value={pairs} onChange={setPairs} lang={lang} />
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {task.options.map((o) => {
                    const isSel = selected.includes(o.id);
                    return (
                      <li key={o.id}>
                        <button
                          type="button"
                          aria-pressed={isSel}
                          onClick={() => toggle(o.id)}
                          className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left leading-snug ${
                            isSel ? "border-ink bg-sheet ring-1 ring-ink" : "border-rule bg-sheet hover:border-ink-soft"
                          }`}
                        >
                          <RichText html={o.textHtml} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <button type="button" onClick={send} disabled={!hasAnswer || pending} className="btn btn-primary mt-5 w-full sm:w-auto">
                {t(lang, "sprintSend")}
              </button>
              {error && (
                <p className="mt-3 rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
                  {error}
                </p>
              )}
            </>
          )}
        </>
      )}

      {!task && <p className="mt-6 text-ink-soft">{t(lang, "sprintDone")}</p>}
    </div>
  );
}

/** Итог и разбор: показываются только после конца пятиминутки. */
function Results({ view, lang }: { view: SprintStudentView; lang: Lang }) {
  const correct = view.correct ?? 0;
  return (
    <div>
      <h1 className="font-serif text-2xl font-semibold">{t(lang, "sprintEndedTitle")}</h1>
      <p className="mt-2 text-lg font-semibold">{t(lang, "scoreOf", { c: correct, n: view.total })}</p>
      <ol className="mt-5 space-y-4">
        {view.tasks.map((task) => (
          <li key={task.id} className="card p-4">
            <p className="text-sm text-muted">{t(lang, "sprintTaskOf", { n: task.n, total: view.total })}</p>
            <RichText as="p" html={task.promptHtml} className="mt-1 font-serif text-lg leading-snug" />
            {task.feedback && (
              <>
                <p className={`mt-2 font-semibold ${task.feedback.isCorrect ? "text-good" : task.feedback.points > 0 ? "text-pending" : "text-bad"}`}>
                  {task.feedback.isCorrect ? t(lang, "correct") : task.feedback.points > 0 ? t(lang, "partly") : t(lang, "wrong")}
                </p>
                {task.type === "matching" ? (
                  <div className="mt-3">
                    <MatchingInput
                      left={task.left}
                      right={task.right}
                      value={task.selectedPairs}
                      onChange={() => {}}
                      disabled
                      feedback={{ selectedPairs: task.selectedPairs, correctPairs: task.feedback.correctPairs }}
                      lang={lang}
                    />
                  </div>
                ) : (
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {task.options
                      .filter((o) => task.feedback!.correctIds.includes(o.id) || task.selectedIds.includes(o.id))
                      .map((o) => (
                        <li key={o.id} className={task.feedback!.correctIds.includes(o.id) ? "text-good" : "text-bad"}>
                          {task.feedback!.correctIds.includes(o.id) ? "✓ " : "✗ "}
                          <RichText html={o.textHtml} />
                        </li>
                      ))}
                  </ul>
                )}
                <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                  <span className="font-semibold">{t(lang, "explanationLabel")}: </span>
                  {task.feedback.explanation}
                </p>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
