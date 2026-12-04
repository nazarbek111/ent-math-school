"use client";

import { useState } from "react";
import { reviewFormulaAction } from "@/app/formula-actions";
import { t, plural, P_CARDS, type Lang } from "@/lib/i18n";
import type { TrainerCard } from "@/lib/formula-trainer";
import Link from "next/link";

/**
 * Тренажёр: лицо — название, оборот — формула и пример. «Знаю» / «не знаю» уходит на сервер,
 * где и считается следующая дата показа. Формулы — не секрет (справочник открыт), поэтому здесь без проверки.
 */
export function FormulaTrainer({ cards, lang, limit }: { cards: TrainerCard[]; lang: Lang; limit: number | null }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [known, setKnown] = useState(0);
  const [unknown, setUnknown] = useState(0);

  if (index >= cards.length) {
    return (
      <div className="card mt-6 p-5">
        <h1 className="font-serif text-2xl font-semibold">{t(lang, "formulaTrainDoneTitle")}</h1>
        <p className="mt-2 text-ink-soft">{t(lang, "formulaTrainDoneBody")}</p>
        <p className="mt-3 flex gap-4 text-sm font-semibold">
          <span className="text-good">{t(lang, "formulaDoneKnown", { n: known })}</span>
          <span className="text-bad">{t(lang, "formulaDoneUnknown", { n: unknown })}</span>
        </p>
        <Link href="/formulas" className="btn btn-quiet mt-5">
          {t(lang, "formulaTrainBack")}
        </Link>
      </div>
    );
  }

  const card = cards[index]!;
  const left = cards.length - index;

  async function answer(isKnown: boolean) {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await reviewFormulaAction(card.termId, isKnown);
      if (!res.ok) {
        if (res.error === "daily_limit") setError(t(lang, "formulaTrainLimit", { n: limit ?? 0 }));
        else if (res.error === "rate_limited") setError(t(lang, "errorRate"));
        else setError(t(lang, "errorGeneric"));
        return;
      }
      if (isKnown) setKnown((k) => k + 1);
      else setUnknown((u) => u + 1);
      setFlipped(false);
      setIndex((i) => i + 1);
    } catch {
      setError(t(lang, "errorGeneric"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <div className="flex items-baseline justify-between text-sm text-muted">
        <span>{t(lang, "formulaTrainLeft", { n: left, w: plural(lang, left, P_CARDS) })}</span>
        <span className="tabular-nums">
          {index + 1} / {cards.length}
        </span>
      </div>

      <div className="card mt-3 p-5 sm:p-6">
        <p className="text-sm text-muted">{t(lang, "formulaTrainFace")}</p>
        <h1 className="mt-2 font-serif text-2xl leading-snug font-semibold">{card.situation}</h1>
        {flipped ? (
          <>
            <p className="mt-5 text-sm text-muted">{card.term}</p>
            <p className="mt-1 font-serif text-xl leading-relaxed break-words">{card.def}</p>
            <p className="mt-4 text-sm text-muted">{t(lang, "formulaTrainExample")}</p>
            <p className="mt-1 leading-relaxed break-words text-ink-soft">{card.example}</p>
          </>
        ) : (
          <button type="button" onClick={() => setFlipped(true)} className="btn btn-quiet mt-6 w-full">
            {t(lang, "formulaTrainShow")}
          </button>
        )}
      </div>

      {flipped && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" disabled={pending} onClick={() => answer(false)} className="btn btn-quiet min-h-12 border-bad text-bad">
            {t(lang, "formulaTrainDont")}
          </button>
          <button type="button" disabled={pending} onClick={() => answer(true)} className="btn btn-primary min-h-12">
            {t(lang, "formulaTrainKnow")}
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
