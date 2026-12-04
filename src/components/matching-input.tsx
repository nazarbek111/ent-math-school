"use client";

import type { OptionView } from "@/lib/practice";
import { t, type Lang } from "@/lib/i18n";
import { RichText } from "./rich-text";

export interface MatchFeedback {
  selectedPairs: Record<string, string>;
  correctPairs: Record<string, string>;
}

/**
 * Соответствие: слева строки, справа выбор из вариантов (native select — удобно на телефоне и с клавиатуры).
 * Правый вариант, уже взятый другой строкой, скрыт из списка. После ответа показываем верные пары.
 */
export function MatchingInput({
  left,
  right,
  value,
  onChange,
  disabled,
  feedback,
  lang,
}: {
  left: OptionView[];
  right: OptionView[];
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  disabled?: boolean;
  feedback?: MatchFeedback | null;
  lang: Lang;
}) {
  const textOf = (id: string) => right.find((r) => r.id === id)?.text ?? "";

  function pick(leftId: string, rightId: string) {
    const next = { ...value };
    if (rightId) next[leftId] = rightId;
    else delete next[leftId];
    onChange(next);
  }

  return (
    <ol className="mt-4 space-y-3" aria-label={t(lang, "chooseMatch")}>
      {left.map((l, i) => {
        const chosen = feedback ? feedback.selectedPairs[l.id] : value[l.id];
        const takenElsewhere = new Set(Object.entries(value).filter(([k]) => k !== l.id).map(([, r]) => r));
        const correct = feedback?.correctPairs[l.id];
        const ok = feedback ? chosen !== undefined && chosen === correct : undefined;
        const border = ok === undefined ? "border-rule" : ok ? "border-good" : "border-bad";
        return (
          <li key={l.id} className={`rounded-xl border-[1.5px] bg-sheet p-3 ${border}`}>
            <p className="font-medium">
              <span className="mr-2 text-muted tabular-nums">{i + 1}.</span>
              <RichText html={l.textHtml} />
            </p>
            <label className="mt-2 block">
              <span className="sr-only">{l.text}</span>
              <select
                className="min-h-11 w-full rounded-lg border-[1.5px] border-rule bg-paper px-3 py-2 text-base disabled:opacity-80"
                value={chosen ?? ""}
                disabled={disabled}
                onChange={(e) => pick(l.id, e.target.value)}
              >
                <option value="">{t(lang, "matchPick")}</option>
                {right
                  .filter((r) => r.id === chosen || !takenElsewhere.has(r.id))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.text}
                    </option>
                  ))}
              </select>
            </label>
            {feedback && ok === false && correct && (
              <p className="mt-2 text-sm text-good">
                {t(lang, "matchCorrectLabel")} {textOf(correct)}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
