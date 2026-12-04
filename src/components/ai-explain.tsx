"use client";

import Link from "next/link";
import { useState } from "react";
import { startAttempt } from "@/app/actions";
import { t, type Lang } from "@/lib/i18n";
import { RichText } from "./rich-text";

type State = { kind: "idle" } | { kind: "loading" } | { kind: "done"; html: string } | { kind: "error"; key: "aiDisabled" | "aiUnavailable" | "aiError" | "errorRate" | "planReqAi" };

/** Под неверным ответом: разбор ошибки ИИ и закрепление темы (10 задач по той же теме). */
export function AiExplain({ attemptId, questionId, topicId, lang }: { attemptId: string; questionId: string; topicId: string; lang: Lang }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function ask() {
    setState({ kind: "loading" });
    try {
      const res = await fetch(`/api/attempts/${attemptId}/explain`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId }),
      });
      const data = (await res.json()) as { ok?: boolean; html?: string; error?: string };
      if (res.ok && data.html) return setState({ kind: "done", html: data.html });
      const key =
        res.status === 402 ? "planReqAi" : data.error === "budget" ? "aiUnavailable" : res.status === 503 ? "aiDisabled" : res.status === 429 ? "errorRate" : "aiError";
      setState({ kind: "error", key });
    } catch {
      setState({ kind: "error", key: "aiError" });
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-rule pt-4">
      {state.kind === "done" ? (
        <div className="rounded-xl bg-law-tint p-3.5">
          <p className="text-xs font-semibold text-law">{t(lang, "aiLabel")}</p>
          <RichText as="p" html={state.html} className="mt-2 block leading-relaxed whitespace-pre-line" />
        </div>
      ) : (
        <button type="button" onClick={ask} disabled={state.kind === "loading"} className="btn btn-quiet w-full border-law text-law">
          <span aria-hidden>✦</span>
          {state.kind === "loading" ? t(lang, "aiLoading") : t(lang, "aiExplain")}
        </button>
      )}
      {state.kind === "error" && (
        <p className="text-sm text-pending">
          {t(lang, state.key)}
          {state.key === "planReqAi" && (
            <>
              {" "}
              <Link href="/plans?feature=ai" className="font-semibold underline underline-offset-4">
                {t(lang, "planChoose")}
              </Link>
            </>
          )}
        </p>
      )}
      <form action={startAttempt}>
        <input type="hidden" name="mode" value="topic" />
        <input type="hidden" name="topicId" value={topicId} />
        <button className="min-h-11 w-full text-sm font-semibold underline underline-offset-4">{t(lang, "drillTopic")}</button>
      </form>
    </div>
  );
}
