"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AttemptView } from "@/lib/practice";
import { t, type Lang } from "@/lib/i18n";
import { IconFlag, IconTimer } from "./icons";
import { MatchingInput } from "./matching-input";
import { RichText } from "./rich-text";

/** Ответ: id вариантов (single/multiple) или пары left → right (matching) */
type Ans = string[] | Record<string, string>;
type Answers = Record<string, Ans>;

function hasAns(a: Ans | undefined): boolean {
  if (!a) return false;
  return Array.isArray(a) ? a.length > 0 : Object.keys(a).length > 0;
}

function fmt(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Пачка ответов: пробник (с таймером) и входной тест (без таймера). Верность здесь не показывается никогда.
 * doneHref — куда перейти после сдачи.
 */
export function ExamRunner({ view, lang, serverNow, doneHref }: { view: AttemptView; lang: Lang; serverNow: number; doneHref: string }) {
  const router = useRouter();
  const qs = view.questions;
  const deadline = view.deadlineAt;
  // Черновик с сервера: переживает закрытие браузера; проверки здесь нет
  const [answers, setAnswers] = useState<Answers>(view.drafts);
  const [flags, setFlags] = useState<Set<string>>(new Set());
  const [index, setIndex] = useState(0);
  // Без дедлайна (входной тест) времени «нет»: Infinity не даёт ни таймера, ни автосдачи
  const [left, setLeft] = useState(deadline !== null ? deadline - serverNow : Infinity);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  // Черновики уходят на сервер по одному в порядке выбора, чтобы поздний запрос не перетёр новый выбор
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  function persistDraft(questionId: string, next: Ans) {
    const body = hasAns(next)
      ? Array.isArray(next)
        ? { questionId, optionIds: next }
        : { questionId, pairs: next }
      : { questionId };
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        const res = await fetch(`/api/attempts/${view.id}/draft`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        // 409 — пробник уже сдан (вторая вкладка или таймер): черновик не нужен
        if (!res.ok && res.status !== 409) setError(t(lang, "errorGeneric"));
      } catch {
        setError(t(lang, "errorGeneric"));
      }
    });
  }

  const submit = useCallback(async () => {
    if (sentRef.current) return;
    sentRef.current = true;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/attempts/${view.id}/finish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: Object.entries(answersRef.current)
            .filter(([, a]) => hasAns(a))
            .map(([questionId, a]) => (Array.isArray(a) ? { questionId, optionIds: a } : { questionId, pairs: a })),
        }),
      });
      if (!res.ok && res.status !== 409) throw new Error(String(res.status));
      const data = (await res.json().catch(() => ({}))) as { late?: boolean };
      router.replace(data.late ? `${doneHref}?late=1` : doneHref);
    } catch {
      sentRef.current = false;
      setSending(false);
      setError(t(lang, "errorGeneric"));
    }
  }, [lang, router, view.id, doneHref]);

  // Таймер: считаем от серверного времени, чтобы не зависеть от часов телефона
  useEffect(() => {
    if (deadline === null) return;
    const offset = serverNow - Date.now();
    const tick = () => {
      const ms = deadline - (Date.now() + offset);
      setLeft(ms);
      if (ms <= 0) submit();
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline, serverNow, submit]);

  // Новый вопрос начинается сверху: на телефоне иначе остаёшься внизу длинного условия предыдущего
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
  }, [index]);

  const q = qs[index];
  const cur = answers[q.id];
  const sel = Array.isArray(cur) ? cur : [];
  const pairs: Record<string, string> = cur && !Array.isArray(cur) ? cur : {};
  const isMatching = q.type === "matching";
  const answeredCount = qs.filter((x) => hasAns(answers[x.id])).length;
  const low = left < 5 * 60_000;
  const timeUp = left <= 0;

  function setAnswer(next: Ans) {
    setAnswers({ ...answers, [q.id]: next });
    persistDraft(q.id, next);
  }

  function toggle(id: string) {
    if (timeUp || sending) return;
    setAnswer(q.type === "single" ? [id] : sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  }

  function toggleFlag() {
    setFlags((f) => {
      const n = new Set(f);
      if (n.has(q.id)) n.delete(q.id);
      else n.add(q.id);
      return n;
    });
  }

  return (
    <div className="pb-32 sm:pb-8">
      {/* Липкая панель: таймер и счётчик */}
      <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-3 border-b border-rule bg-paper/95 px-4 py-2.5 backdrop-blur">
        {deadline !== null ? (
          <span
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold tabular-nums ${low ? "bg-bad-tint text-bad" : "bg-sheet text-ink"}`}
            role="timer"
            aria-live={low ? "polite" : "off"}
          >
            <IconTimer className="h-[18px] w-[18px]" />
            {fmt(left)}
          </span>
        ) : (
          <span className="text-sm font-semibold text-ink-soft">{t(lang, "planDiagTitle")}</span>
        )}
        <span className="ml-auto text-sm text-muted">
          {answeredCount}/{qs.length}
        </span>
      </div>

      {timeUp && <p className="mt-3 rounded-lg bg-pending-tint px-3 py-2 text-sm text-pending">{t(lang, "examTimeUp")}</p>}

      <div className="mt-4 flex items-baseline justify-between gap-3 text-sm text-muted">
        <span>{t(lang, "questionOf", { n: index + 1, total: qs.length })}</span>
        <button
          onClick={toggleFlag}
          className={`flex min-h-9 items-center gap-1 rounded-lg px-2 ${flags.has(q.id) ? "text-pending" : "text-muted hover:text-ink"}`}
          aria-pressed={flags.has(q.id)}
        >
          <IconFlag className="h-4 w-4" />
          {t(lang, "examFlag")}
        </button>
      </div>

      <RichText as="h1" html={q.promptHtml} className="mt-2 block font-serif text-[1.5rem] leading-tight font-bold tracking-tight sm:text-[1.85rem]" />
      {q.figureSvg && <RichText as="div" html={q.figureSvg} className="fig mt-3 max-w-xs" />}
      {q.stimulusHtml && (
        <div className="card mt-3 p-4">
          <p className="text-sm text-muted">{t(lang, "stimulusLabel")}</p>
          <RichText as="p" html={q.stimulusHtml} className="mt-1 leading-relaxed whitespace-pre-line" />
        </div>
      )}
      <p className="mt-2 text-sm text-muted">{t(lang, isMatching ? "chooseMatch" : q.type === "single" ? "chooseOne" : "chooseMany")}</p>

      {isMatching && (
        <MatchingInput
          left={q.left}
          right={q.right}
          value={pairs}
          onChange={(next) => !timeUp && !sending && setAnswer(next)}
          disabled={timeUp || sending}
          lang={lang}
        />
      )}

      <ul className="mt-4 space-y-2.5">
        {q.options.map((o) => {
          const on = sel.includes(o.id);
          return (
            <li key={o.id}>
              <button
                type="button"
                role={q.type === "single" ? "radio" : "checkbox"}
                aria-checked={on}
                onClick={() => toggle(o.id)}
                className={`press flex min-h-14 w-full items-center gap-3 rounded-[20px] border-2 px-4 py-3 text-left transition-colors ${
                  on ? "border-law bg-law-tint text-law" : "border-rule bg-sheet hover:border-muted"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center border-[1.5px] ${q.type === "single" ? "rounded-full" : "rounded-[5px]"} ${
                    on ? "border-current bg-current" : "border-muted"
                  }`}
                  aria-hidden
                >
                  {on && <span className={`bg-sheet ${q.type === "single" ? "h-2 w-2 rounded-full" : "h-2.5 w-2.5 rounded-[2px]"}`} />}
                </span>
                <RichText html={o.textHtml} className="flex-1" />
              </button>
            </li>
          );
        })}
      </ul>

      {/* Карта вопросов */}
      <section className="mt-6">
        <h2 className="text-sm font-semibold text-muted">{t(lang, "examMap")}</h2>
        <div className="mt-2 grid grid-cols-8 gap-1.5 sm:grid-cols-10">
          {qs.map((x, i) => {
            const done = hasAns(answers[x.id]);
            return (
              <button
                key={x.id}
                onClick={() => setIndex(i)}
                aria-label={`${i + 1}`}
                aria-current={i === index}
                className={`relative h-10 rounded-lg text-sm font-semibold tabular-nums ${
                  i === index ? "ring-2 ring-ink" : ""
                } ${done ? "bg-law text-on-accent" : "border border-rule bg-sheet text-ink-soft"}`}
              >
                {i + 1}
                {flags.has(x.id) && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-pending" aria-hidden />}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <p className="mt-4 rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
          {error}
        </p>
      )}

      {confirming && (
        <div className="fixed inset-0 z-30 grid place-items-end bg-ink/30 p-4 sm:place-items-center" role="dialog" aria-modal="true">
          <div className="card w-full max-w-sm p-5">
            <p className="text-lg font-semibold">{t(lang, "examConfirm", { n: qs.length - answeredCount })}</p>
            <div className="mt-5 flex gap-3">
              <button className="btn btn-quiet flex-1" onClick={() => setConfirming(false)}>
                {t(lang, "examConfirmNo")}
              </button>
              <button className="btn btn-primary flex-1" onClick={submit} disabled={sending}>
                {t(lang, "examConfirmYes")}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mt-6 sm:border-0 sm:bg-transparent sm:p-0">
        {/* Главное действие — перейти дальше. Сдать можно в любой момент, но это вторичная кнопка (с подтверждением),
            и только на последнем вопросе она становится главной. */}
        <div className="mx-auto flex max-w-3xl gap-2">
          <button
            className="btn btn-quiet px-4"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            aria-label={t(lang, "prevQuestion")}
          >
            ‹
          </button>
          <button
            className={`btn ${index === qs.length - 1 ? "btn-primary flex-1" : "btn-quiet px-3 sm:px-4"}`}
            disabled={sending}
            onClick={() => (answeredCount < qs.length ? setConfirming(true) : submit())}
          >
            {t(lang, view.mode === "diagnostic" ? "planDiagFinish" : "examFinish")}
          </button>
          {index < qs.length - 1 && (
            <button className="btn btn-primary flex-1" onClick={() => setIndex((i) => Math.min(qs.length - 1, i + 1))}>
              {t(lang, "nextShort")} <span aria-hidden>›</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
