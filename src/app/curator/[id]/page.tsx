import { redirect } from "next/navigation";
import { ChatThread } from "@/components/chat-thread";
import { Header } from "@/components/header";
import { HomeworkBadge } from "@/components/homework-badge";
import { MasteryChip } from "@/components/mastery-chip";
import { getStudentDetail } from "@/lib/curator";
import { formatDate, formatDateTime, t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { chatMessages, listHomeworkForStudent, markChatRead, scoreForecast } from "@/lib/school";
import { RichText } from "@/components/rich-text";
import { mathToHtml } from "@/lib/math";

/** Прогноз по предметам для куратора: тот же набор, что у ученика на странице прогресса */
const CURATOR_FORECASTS = [
  { id: "math", of: "forecastOf" },
  { id: "literacy", of: "forecastOfLiteracy" },
] as const;

export default async function StudentPage(props: PageProps<"/curator/[id]">) {
  const { id } = await props.params;
  const { chat, chat_error } = await props.searchParams;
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

  await markChatRead(me.id, s.id, "curator");
  // Прогноз по двум предметам, как у ученика: профиль из 50, грамотность из 10
  const [hw, messages, forecasts] = await Promise.all([
    listHomeworkForStudent(s.id, me.id, lang, "curator"),
    chatMessages(me.id, s.id, "curator"),
    Promise.all(CURATOR_FORECASTS.map((fc) => scoreForecast(s.id, fc.id))),
  ]);

  return (
    <>
      <Header lang={lang} back="/curator" path={`/curator/${id}`} title={t(lang, "curatorTitle")} />
      <main className="mx-auto max-w-3xl px-4">
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">{s.name}</h1>
          {CURATOR_FORECASTS.map((fc, i) => {
            const f = forecasts[i];
            if (!f.ready) return null;
            return (
              <p key={fc.id} className="text-right">
                <span className="font-serif text-3xl font-semibold tabular-nums">{f.score}</span>
                <span className="ml-1 text-sm text-muted">{t(lang, fc.of)}</span>
              </p>
            );
          })}
        </div>

        {s.planEndedAt && (
          <p className="card mt-4 p-4 text-sm leading-snug">
            <span className="font-semibold text-bad">{t(lang, "planEndedMark", { date: formatDate(s.planEndedAt, lang) })}.</span> {t(lang, "curatorReadonlyNote")}
          </p>
        )}

        <div className="mt-5">
          <ChatThread lang={lang} viewer="curator" messages={messages} studentId={s.id} sent={chat === "sent"} error={chat_error} />
        </div>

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
                  <RichText as="p" html={mathToHtml(m.prompt)} className="mt-2 block font-medium" />
                  <p className="mt-2 text-sm">
                    <span className="text-muted">{t(lang, "yourAnswer")}: </span>
                    <RichText html={m.chosen.map((c) => mathToHtml(c)).join("; ")} className="font-semibold text-bad" />
                  </p>
                  <p className="text-sm">
                    <span className="text-muted">{t(lang, "rightAnswer")}: </span>
                    <RichText html={m.correct.map((c) => mathToHtml(c)).join("; ")} className="font-semibold text-good" />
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
