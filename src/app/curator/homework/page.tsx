import { redirect } from "next/navigation";
import { createHomeworkAction, deleteHomeworkAction } from "@/app/school-actions";
import { CuratorTabs } from "@/components/curator-tabs";
import { Header } from "@/components/header";
import { HomeworkBadge } from "@/components/homework-badge";
import { formatDate, P_TASKS, plural, t, type DictKey } from "@/lib/i18n";
import { getSubjects, getTopicsOverview } from "@/lib/practice";
import { HW_TASKS_DEFAULT, HW_TASKS_MAX, HW_TASKS_MIN } from "@/lib/school-rules";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { listHomeworkForCurator, studentsOf } from "@/lib/school";

/** Завтрашняя дата по Алматы — значение по умолчанию для срока. */
function tomorrowAlmaty() {
  return new Date(Date.now() + 5 * 3600_000 + 24 * 3600_000).toISOString().slice(0, 10);
}

export default async function CuratorHomeworkPage(props: PageProps<"/curator/homework">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") redirect("/curator");
  const { error, created } = await props.searchParams;
  const ERR: Record<string, DictKey> = { date: "hwErr", topic: "hwErr", tasks: "hwErrTasks", nobody: "hwErrNobody" };
  const errCode = typeof error === "string" ? error : "";

  const [list, subjects, students] = await Promise.all([listHomeworkForCurator(me.id, lang), getSubjects(lang), studentsOf(me.id)]);
  const topics = (await Promise.all(subjects.map((s) => getTopicsOverview(null, s.id, lang)))).flat();

  return (
    <>
      <Header lang={lang} path="/curator/homework" />
      <main className="mx-auto max-w-3xl px-4">
        <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{t(lang, "curatorTitle")}</h1>
        <CuratorTabs lang={lang} active="/curator/homework" />

        <form action={createHomeworkAction} className="rise card mt-5 space-y-4 p-4" style={{ animationDelay: "60ms" }}>
          <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "hwNew")}</h2>
          <div className="grid gap-4 sm:grid-cols-[1.5fr_1fr]">
            <label className="block">
              <span className="label">{t(lang, "hwTopic")}</span>
              <select name="topicId" className="field" defaultValue="mixed">
                <option value="mixed">{t(lang, "hwMixed")}</option>
                {topics.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">{t(lang, "hwDue")}</span>
              <input type="date" name="dueDate" required defaultValue={tomorrowAlmaty()} className="field" />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
            <label className="block">
              <span className="label">{t(lang, "hwTasks")}</span>
              <input
                type="number"
                name="taskCount"
                required
                min={HW_TASKS_MIN}
                max={HW_TASKS_MAX}
                step={1}
                defaultValue={HW_TASKS_DEFAULT}
                className="field"
                aria-describedby="hw-tasks-hint"
              />
              <span id="hw-tasks-hint" className="mt-1 block text-xs text-muted">
                {t(lang, "hwTasksHint")}
              </span>
            </label>
            <label className="block">
              <span className="label">{t(lang, "hwComment")}</span>
              <input name="comment" maxLength={300} className="field" placeholder={t(lang, "hwCommentPh")} />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="label">{t(lang, "hwWho")}</legend>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="who" value="all" defaultChecked className="h-5 w-5 accent-law" />
              <span>{t(lang, "hwWhoAll")}</span>
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="who" value="pick" className="h-5 w-5 accent-law" />
              <span>{t(lang, "hwWhoPick")}</span>
            </label>
            {students.length > 0 && (
              <ul className="card grid gap-1 p-2 sm:grid-cols-2" aria-label={t(lang, "hwWhoPickTitle")}>
                {students.map((st) => (
                  <li key={st.id}>
                    <label className="flex min-h-10 items-center gap-2 rounded-lg px-2">
                      <input type="checkbox" name="studentId" value={st.id} className="h-5 w-5 accent-law" />
                      <span>{st.name ?? "—"}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>

          {ERR[errCode] && (
            <p className="rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
              {t(lang, ERR[errCode])}
            </p>
          )}
          {created && <p className="text-sm text-good">{t(lang, "hwCreated")}</p>}
          <button className="btn btn-primary press w-full sm:w-auto">{t(lang, "hwCreate")}</button>
        </form>

        <section className="mt-6 space-y-4">
          {list.length === 0 && <p className="text-ink-soft">{t(lang, "hwEmptyCurator")}</p>}
          {list.map((h, i) => {
            const done = h.students.filter((s) => s.status.state === "done" || s.status.state === "late").length;
            return (
              <article key={h.id} className="rise card p-4" style={{ animationDelay: `${120 + i * 90}ms` }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold tracking-tight">{h.title ?? t(lang, "hwMixed")}</h3>
                    <p className="text-sm text-muted">
                      {t(lang, "hwDueOn", { date: formatDate(h.dueAt, lang) })}
                      {` · ${h.taskCount} ${plural(lang, h.taskCount, P_TASKS)}`}
                      {h.individual && ` · ${t(lang, "hwOnlySelected")}`}
                      {h.dueAt < Date.now() && ` · ${t(lang, "hwClosed")}`}
                    </p>
                    {h.comment && <p className="mt-1 text-sm text-ink-soft">{h.comment}</p>}
                  </div>
                  <span className="rounded-full bg-law-tint px-3 py-1 text-sm font-semibold text-law tabular-nums">{t(lang, "hwDoneCount", { done, total: h.students.length })}</span>
                </div>
                {h.students.length > 0 && (
                  <ul className="mt-3 divide-y divide-rule border-t border-rule">
                    {h.students.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-3 py-2">
                        <span>{s.name}</span>
                        <HomeworkBadge status={s.status} dueAt={h.dueAt} lang={lang} />
                      </li>
                    ))}
                  </ul>
                )}
                <form action={deleteHomeworkAction} className="mt-2 text-right">
                  <input type="hidden" name="id" value={h.id} />
                  <button className="min-h-10 text-sm text-muted underline underline-offset-4 hover:text-bad">{t(lang, "delete")}</button>
                </form>
              </article>
            );
          })}
        </section>
      </main>
    </>
  );
}
