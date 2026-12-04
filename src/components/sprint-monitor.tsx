"use client";

import { useEffect, useState } from "react";
import { endSprintAction } from "@/app/sprint-actions";
import { t, type Lang } from "@/lib/i18n";
import type { MonitorPayload } from "@/lib/sprint";
import { formatCountdown } from "@/lib/sprint-rules";

const STATE_KEY = { not_started: "sprintStateNot", solving: "sprintStateSolving", done: "sprintStateDone" } as const;
const STATE_ORDER = { solving: 0, done: 1, not_started: 2 } as const;

/**
 * Монитор куратора: поллинг раз в 4 секунды (без WebSocket), пока пятиминутка идёт.
 * Данные приходят из /api/curator/sprints/[id], где проверяется, что пятиминутка — этого куратора.
 */
export function SprintMonitor({ initial, lang }: { initial: MonitorPayload; lang: Lang }) {
  const [data, setData] = useState(initial);
  const [offset] = useState(() => initial.serverNow - Date.now());
  const [clock, setClock] = useState(() => Date.now());

  useEffect(() => {
    if (!data.active) return;
    let stopped = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/curator/sprints/${initial.id}`, { cache: "no-store" });
        if (res.ok && !stopped) setData((await res.json()) as MonitorPayload);
      } catch {
        // сеть моргнула — пробуем на следующем тике
      }
    };
    const poller = setInterval(poll, 4000);
    const ticker = setInterval(() => setClock(Date.now()), 1000);
    return () => {
      stopped = true;
      clearInterval(poller);
      clearInterval(ticker);
    };
  }, [initial.id, data.active]);

  const remaining = Math.min(data.endsAt, data.endedAt ?? data.endsAt) - (clock + offset);
  const students = [...data.students].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.name.localeCompare(b.name));

  return (
    <div className="mt-5 space-y-6">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm text-muted">{data.topicName}</p>
          <p className="font-serif text-xl font-semibold">
            {data.active ? t(lang, "sprintLive") : t(lang, "sprintStatusEnded")}
          </p>
          {data.active && <p className="text-sm tabular-nums text-ink-soft">{t(lang, "sprintTimeLeft", { time: formatCountdown(remaining) })}</p>}
        </div>
        {data.active && (
          <form action={endSprintAction}>
            <input type="hidden" name="id" value={data.id} />
            <button className="btn btn-quiet min-h-11">{t(lang, "sprintStop")}</button>
          </form>
        )}
      </div>
      {data.active && <p className="text-sm text-muted">{t(lang, "sprintLiveNote")}</p>}

      <section>
        <h2 className="font-serif text-xl font-semibold">{t(lang, "sprintLive")}</h2>
        {students.length === 0 ? (
          <p className="mt-2 text-ink-soft">{t(lang, "sprintNoStudents")}</p>
        ) : (
          <div className="card mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-rule text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">{t(lang, "sprintStudentCol")}</th>
                  <th scope="col" className="px-4 py-2 font-medium">{t(lang, "sprintAnsweredCol")}</th>
                  <th scope="col" className="px-4 py-2 font-medium">{t(lang, "sprintCorrectCol")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5">
                      <span className="font-semibold">{s.name || "—"}</span>
                      <span className="ml-2 text-muted">{t(lang, STATE_KEY[s.state])}</span>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">
                      {s.answered} / {data.total}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums">{s.correct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="font-serif text-xl font-semibold">{t(lang, "sprintByTask")}</h2>
        <ol className="card mt-3 divide-y divide-rule">
          {data.tasks.map((tk) => (
            <li key={tk.questionId} className="px-4 py-3">
              <p className="text-sm text-muted">{t(lang, "sprintTaskOf", { n: tk.n, total: data.total })}</p>
              <p className="mt-0.5 leading-snug">{tk.prompt}</p>
              <p className="mt-1.5 text-sm font-semibold">
                {tk.percent === null ? <span className="font-normal text-muted">{t(lang, "sprintNoAnswers")}</span> : t(lang, "sprintPercent", { p: tk.percent, a: tk.answered, n: data.total })}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
