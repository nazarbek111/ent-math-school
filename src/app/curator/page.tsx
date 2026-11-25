import Link from "next/link";
import { redirect } from "next/navigation";
import { CuratorTabs } from "@/components/curator-tabs";
import { Header } from "@/components/header";
import { listStudents } from "@/lib/curator";
import { unreadFromStudents } from "@/lib/school";
import { formatDate, t, type Lang } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";

const DAY = 24 * 60 * 60 * 1000;

function ago(ts: number | null, lang: Lang) {
  if (!ts) return t(lang, "never");
  return new Date(ts).toLocaleDateString(lang === "kz" ? "kk-KZ" : "ru-RU", { day: "numeric", month: "short" });
}

export default async function CuratorPage() {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login");
  if (me.role !== "curator") {
    return (
      <>
        <Header lang={lang} path="/curator" />
        <main className="mx-auto max-w-xl px-4">
          <p className="mt-6 text-ink-soft">{t(lang, "onlyCurators")}</p>
        </main>
      </>
    );
  }

  const [students, unread] = await Promise.all([listStudents(me.id, lang), unreadFromStudents(me.id)]);
  const now = Date.now();

  return (
    <>
      <Header lang={lang} path="/curator" />
      <main className="mx-auto max-w-3xl px-4">
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-semibold tracking-tight">{t(lang, "curatorTitle")}</h1>
            <p className="mt-1 text-ink-soft">{t(lang, "studentsCount", { n: students.length })}</p>
          </div>
          <div className="rounded-xl border-2 border-law px-3 py-1.5 text-law">
            <div className="text-xs font-medium">{t(lang, "curatorCodeTitle")}</div>
            <div className="font-serif text-xl font-bold tracking-[0.18em] tabular-nums">{me.curatorCode}</div>
          </div>
        </div>
        <CuratorTabs lang={lang} active="/curator" />

        {students.length === 0 ? (
          <p className="card mt-5 p-4 text-ink-soft">{t(lang, "curatorEmpty")}</p>
        ) : (
          <ul className="mt-5 space-y-3">
            {students.map((s) => {
              const inactive = !s.lastAt || now - s.lastAt > 3 * DAY;
              const acc = s.accuracy === null ? "—" : `${Math.round(s.accuracy * 100)}%`;
              return (
                <li key={s.id}>
                  <Link href={`/curator/${s.id}`} className="card block p-4 hover:border-ink-soft">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="flex items-center gap-2 text-lg font-semibold">
                        {s.name}
                        {s.planEndedAt ? (
                          <span className="text-sm font-normal text-bad">{t(lang, "planEndedMark", { date: formatDate(s.planEndedAt, lang) })}</span>
                        ) : null}
                        {unread.get(s.id) ? (
                          <span className="rounded-full bg-pen px-2 py-0.5 text-xs font-bold text-on-ink" aria-label={t(lang, "chatMsgUnread")}>
                            {unread.get(s.id)}
                          </span>
                        ) : null}
                      </span>
                      <span className={`text-sm ${inactive ? "font-semibold text-bad" : "text-muted"}`}>
                        {inactive && s.lastAt ? t(lang, "inactiveWarn") : `${t(lang, "colLast")}: ${ago(s.lastAt, lang)}`}
                      </span>
                    </div>
                    <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                      {[
                        [String(s.week), t(lang, "colWeek")],
                        [acc, t(lang, "colAccuracy")],
                        [String(s.due), t(lang, "colDue")],
                        [String(s.weakTopics), t(lang, "colWeak")],
                      ].map(([v, l], i) => (
                        <div key={l} className="rounded-lg bg-paper px-1 py-2">
                          <dd className={`font-serif text-xl font-semibold tabular-nums ${i === 3 && s.weakTopics > 0 ? "text-bad" : ""}`}>{v}</dd>
                          <dt className="text-[0.7rem] leading-tight text-muted">{l}</dt>
                        </div>
                      ))}
                    </dl>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
