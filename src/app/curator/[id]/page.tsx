import { redirect } from "next/navigation";
import { sendNoteAction } from "@/app/school-actions";
import { Header } from "@/components/header";
import { HomeworkBadge } from "@/components/homework-badge";
import { MasteryChip } from "@/components/mastery-chip";
import { getStudentDetail } from "@/lib/curator";
import { formatDate, formatDateTime, t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { listHomeworkForStudent, notesForPair, scoreForecast } from "@/lib/school";

export default async function StudentPage(props: PageProps<"/curator/[id]">) {
  const { id } = await props.params;
  const { sent, error } = await props.searchParams;
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") redirect("/curator");

  const s = await getStudentDetail(me.id, id, lang);
  if (!s) {
    return (
      <>
        <Header lang={lang} back="/curator" path={`/curator/${id}`} title={t(lang, "curatorTitle")} />
        <main className="mx-auto max-w-xl px-4">
          <p className="mt-6 text-ink-soft">{t(lang, "studentNotFound")}</p>
        </main>
      </>
    );
  }

  const [hw, notes, forecast] = await Promise.all([listHomeworkForStudent(s.id, me.id, lang), notesForPair(me.id, s.id), scoreForecast(s.id)]);

  return (
    <>
      <Header lang={lang} back="/curator" path={`/curator/${id}`} title={t(lang, "curatorTitle")} />
      <main className="mx-auto max-w-3xl px-4">
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">{s.name}</h1>
          {forecast.ready && (
            <p className="text-right">
              <span className="font-serif text-3xl font-semibold tabular-nums">{forecast.score}</span>
              <span className="ml-1 text-sm text-muted">{t(lang, "forecastOf")}</span>
            </p>
          )}
        </div>

        <section id="note" className="card mt-5 scroll-mt-6 p-4">
          <h2 className="font-serif text-xl font-semibold">{t(lang, "noteTitle")}</h2>
          <form action={sendNoteAction} className="mt-3 space-y-3">
            <input type="hidden" name="studentId" value={s.id} />
            <textarea name="text" required maxLength={1000} rows={3} className="field h-auto py-3" placeholder={t(lang, "notePh")} />
            {sent && <p className="text-sm text-good">{t(lang, "noteSent")}</p>}
            {error && <p className="text-sm text-bad">{t(lang, "noteErr")}</p>}
            <button className="btn btn-primary w-full sm:w-auto">{t(lang, "noteSend")}</button>
          </form>
          {notes.length > 0 && (
            <ul className="mt-4 space-y-3 border-t border-rule pt-3">
              {notes.map((n) => (
                <li key={n.id} className="text-sm">
                  <p className="leading-relaxed whitespace-pre-line">{n.text}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {formatDateTime(n.at, lang)}, {t(lang, n.read ? "noteRead" : "noteUnread")}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {hw.length > 0 && (
          <section className="mt-5">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "tabHomework")}</h2>
            <ul className="card mt-3 divide-y divide-rule">
              {hw.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span>
                    <span className="block font-medium">{h.title ?? t(lang, "hwMixed")}</span>
                    <span className="text-sm text-muted">{t(lang, "hwDueOn", { date: formatDate(h.dueAt, lang) })}</span>
                  </span>
                  <HomeworkBadge status={h.status} dueAt={h.dueAt} lang={lang} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {s.subjects.map((sub) => (
          <section key={sub.id} className="mt-5">
            <h2 className="font-serif text-xl font-semibold">
              {t(lang, "topicMap")} · {sub.name}
            </h2>
            <ul className="card mt-3 divide-y divide-rule">
              {sub.topics.map((tp) => (
                <li key={tp.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block font-medium">{tp.name}</span>
                    <span className="text-sm text-muted">
                      {tp.mastery.answered}/{tp.mastery.total}
                      {tp.mastery.accuracy !== null && ` · ${Math.round(tp.mastery.accuracy * 100)}%`}
                    </span>
                  </span>
                  <MasteryChip mastery={tp.mastery} lang={lang} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section className="mt-6">
          <h2 className="font-serif text-xl font-semibold">{t(lang, "recentMistakes")}</h2>
          {s.mistakes.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t(lang, "noMistakes")}</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {s.mistakes.map((m, i) => (
                <li key={i} className="card p-4">
                  <div className="flex justify-between gap-3 text-sm text-muted">
                    <span>{m.topic}</span>
                    <span>{new Date(m.at).toLocaleDateString(lang === "kz" ? "kk-KZ" : "ru-RU", { day: "numeric", month: "short" })}</span>
                  </div>
                  <p className="mt-2 font-medium">{m.prompt}</p>
                  <p className="mt-2 text-sm">
                    <span className="text-muted">{t(lang, "yourAnswer")}: </span>
                    <span className="font-semibold text-bad">{m.chosen.join(", ")}</span>
                  </p>
                  <p className="text-sm">
                    <span className="text-muted">{t(lang, "rightAnswer")}: </span>
                    <span className="font-semibold text-good">{m.correct.join(", ")}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
