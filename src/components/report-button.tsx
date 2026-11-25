"use client";

import { useState } from "react";
import { t, type Lang } from "@/lib/i18n";
import { IconFlag } from "./icons";

const REASONS = [
  ["wrong_answer", "reasonWrong"],
  ["outdated", "reasonOutdated"],
  ["unclear", "reasonUnclear"],
  ["translation", "reasonTranslation"],
  ["other", "reasonOther"],
] as const;

/** «Нашёл ошибку»: жалоба уходит в админку, там видно, какие вопросы чинить первыми. */
export function ReportButton({ questionId, lang }: { questionId: string; lang: Lang }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number][0]>("wrong_answer");
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function send() {
    setState("sending");
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, reason, comment: comment.trim() || undefined }),
      });
      setState(res.ok ? "sent" : "error");
      if (res.ok) setOpen(false);
    } catch {
      setState("error");
    }
  }

  if (state === "sent") return <p className="mt-3 text-sm text-good">{t(lang, "reportThanks")}</p>;

  return (
    <div className="mt-3">
      {!open ? (
        <button onClick={() => setOpen(true)} className="flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-ink">
          <IconFlag className="h-4 w-4" />
          {t(lang, "report")}
        </button>
      ) : (
        <div className="rounded-xl border border-rule bg-paper p-3">
          <p className="font-semibold">{t(lang, "reportTitle")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {REASONS.map(([value, key]) => (
              <button
                key={value}
                onClick={() => setReason(value)}
                aria-pressed={reason === value}
                className={`rounded-full border px-3 py-1.5 text-sm ${reason === value ? "border-ink bg-ink text-on-ink" : "border-rule bg-sheet"}`}
              >
                {t(lang, key)}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-sm text-muted">
            {t(lang, "reportComment")}
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 500))}
              rows={2}
              className="mt-1 block w-full rounded-lg border border-rule bg-sheet px-3 py-2 text-base text-ink"
            />
          </label>
          {state === "error" && <p className="mt-2 text-sm text-bad">{t(lang, "errorGeneric")}</p>}
          <div className="mt-3 flex gap-2">
            <button className="btn btn-quiet min-h-10 flex-1 text-sm" onClick={() => setOpen(false)}>
              {t(lang, "reportCancel")}
            </button>
            <button className="btn btn-primary min-h-10 flex-1 text-sm" onClick={send} disabled={state === "sending"}>
              {t(lang, "reportSend")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
