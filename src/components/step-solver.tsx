"use client";

import { useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { RichText } from "./rich-text";

/**
 * Разбор по шагам: показываем по одному шагу («Следующий шаг»).
 * Шаг с типичной ошибкой помечен атрибутом data-mistake и цветом bad.
 */
export function StepSolver({ steps, lang }: { steps: { html: string; mistake: boolean }[]; lang: Lang }) {
  const [shown, setShown] = useState(1);
  const total = steps.length;
  return (
    <div>
      <ol className="space-y-3">
        {steps.slice(0, shown).map((s, i) => (
          <li key={i} className="relative pl-9">
            <span className="absolute top-0 left-0 w-6 text-right text-sm text-muted tabular-nums">{i + 1}</span>
            <RichText as="div" html={s.html} className="block leading-[1.65]" />
            {s.mistake && (
              <p data-mistake="true" className="mt-1 flex items-start gap-1.5 text-[1.05rem] font-semibold text-bad">
                <span aria-hidden>✗</span>
                <span>{t(lang, "typicalMistake")}</span>
              </p>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">{t(lang, "stepProgress", { n: shown, total })}</span>
        {shown < total && (
          <>
            <button type="button" className="btn btn-quiet min-h-10" onClick={() => setShown((n) => n + 1)}>
              {t(lang, "nextStep")}
            </button>
            <button type="button" className="text-sm text-muted underline underline-offset-4" onClick={() => setShown(total)}>
              {t(lang, "showAllSteps")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
