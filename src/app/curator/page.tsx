import Link from "next/link";
import { redirect } from "next/navigation";
import { CuratorTabs } from "@/components/curator-tabs";
import { Mascot } from "@/components/mascot";
import { Header } from "@/components/header";
import { listStudents, type StudentRow } from "@/lib/curator";
import { listHomeworkForStudent, unreadFromStudents } from "@/lib/school";
import { attentionReasons, sortByAttention, type AttentionReason } from "@/lib/attention";
import { t, type Lang } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";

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

  const [rows, unread] = await Promise.all([listStudents(me.id, lang), unreadFromStudents(me.id)]);
  const now = Date.now();
  // Просроченные домашки: срок прошёл, а домашка не сдана
  const overdue = await Promise.all(
    rows.map(
      async (s) =>
        (await listHomeworkForStudent(s.id, me.id, lang, "curator")).filter((h) => h.dueAt < now && (h.status.state === "todo" || h.status.state === "started")).length,
    ),
  );
  const students = sortByAttention(
    rows.map((s, i) => ({
      ...s,
      reasons: attentionReasons(
        { lastAt: s.lastAt, week: s.week, accuracy: s.accuracy, overdueHomework: overdue[i], unread: unread.get(s.id) ?? 0, planEndedAt: s.planEndedAt },
        s.total,
        now,
      ),
    })),
  );
  const needs = students.filter((s) => s.reasons.length > 0);
  const others = students.filter((s) => s.reasons.length === 0);

  return (
    <>
      <Header lang={lang} path="/curator" />
      <main className="mx-auto max-w-3xl px-4">
        <div className="rise mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight">{t(lang, "curatorTitle")}</h1>
            <p className="mt-1 text-ink-soft">{t(lang, "studentsCount", { n: students.length })}</p>
          </div>
          <div className="rounded-[20px] border-2 border-law bg-law-tint px-3 py-1.5 text-law">
            <div className="text-xs font-medium">{t(lang, "curatorCodeTitle")}</div>
            <div className="font-serif text-xl font-bold tracking-[0.18em] tabular-nums">{me.curatorCode}</div>
          </div>
        </div>
        <CuratorTabs lang={lang} active="/curator" />

        {students.length === 0 ? (
          <p className="card mt-5 p-4 text-ink-soft">{t(lang, "curatorEmpty")}</p>
        ) : (
          <>
            <section className="rise mt-5" style={{ animationDelay: "60ms" }} aria-labelledby="attn-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="attn-title" className="font-serif text-2xl font-bold tracking-tight">
                  {t(lang, "attnTitle")} {needs.length > 0 && <span className="text-pen tabular-nums">· {needs.length}</span>}
                </h2>
                <Mascot mood={needs.length > 0 ? "think" : "happy"} size={56} />
              </div>
              {needs.length === 0 ? (
                <p className="mt-2 text-ink-soft">{t(lang, "attnNone")}</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {needs.map((s, i) => (
                    <StudentCard key={s.id} s={s} lang={lang} delay={120 + i * 90} />
                  ))}
                </ul>
              )}
            </section>
            {others.length > 0 && (
              <section className="rise mt-8" style={{ animationDelay: "180ms" }} aria-labelledby="others-title">
                <h2 id="others-title" className="font-serif text-xl font-bold tracking-tight">{t(lang, needs.length ? "attnOthers" : "attnAll")}</h2>
                <ul className="mt-3 space-y-3">
                  {others.map((s, i) => (
                    <StudentCard key={s.id} s={s} lang={lang} delay={240 + i * 90} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}

function reasonText(r: AttentionReason, lang: Lang): string {
  switch (r.kind) {
    case "overdue":
      return t(lang, "attnOverdue", { n: r.count });
    case "inactive":
      return r.days === null ? t(lang, "attnNever") : t(lang, "attnInactive", { n: r.days });
    case "lowAccuracy":
      return t(lang, "attnLowAcc", { n: Math.round(r.accuracy * 100) });
    case "unread":
      return t(lang, "attnUnread", { n: r.count });
    case "planEnded":
      return t(lang, "attnPlanEnded");
  }
}

/** Карточка ученика: причины внимания — пометки красной ручкой куратора, ниже короткая сводка. */
function StudentCard({ s, lang, delay }: { s: StudentRow & { reasons: AttentionReason[] }; lang: Lang; delay: number }) {
  const acc = s.accuracy === null ? "—" : `${Math.round(s.accuracy * 100)}%`;
  return (
    <li className="rise" style={{ animationDelay: `${delay}ms` }}>
      <Link href={`/curator/${s.id}`} className={`card press block p-4 hover:border-ink-soft ${s.reasons.length ? "border-l-4 border-l-pen" : ""}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-lg font-semibold">{s.name}</span>
          <span className="text-sm text-muted">
            {t(lang, "colLast")}: {ago(s.lastAt, lang)}
          </span>
        </div>
        {s.reasons.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {s.reasons.map((r) => (
              <li key={r.kind} className="rounded-full bg-bad-tint px-2.5 py-0.5 text-sm font-medium text-bad">
                {reasonText(r, lang)}
              </li>
            ))}
          </ul>
        )}
        <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
          {[
            [String(s.week), t(lang, "colWeek")],
            [acc, t(lang, "colAccuracy")],
            [String(s.due), t(lang, "colDue")],
            [String(s.weakTopics), t(lang, "colWeak")],
          ].map(([v, l]) => (
            <div key={l} className="rounded-lg bg-paper px-1 py-2">
              <dd className="font-serif text-xl font-semibold tabular-nums">{v}</dd>
              <dt className="text-[0.7rem] leading-tight text-muted">{l}</dt>
            </div>
          ))}
        </dl>
      </Link>
    </li>
  );
}
