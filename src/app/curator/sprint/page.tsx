import Link from "next/link";
import { redirect } from "next/navigation";
import { createSprintAction } from "@/app/sprint-actions";
import { CuratorTabs } from "@/components/curator-tabs";
import { Header } from "@/components/header";
import { formatDateTime, t, type DictKey } from "@/lib/i18n";
import { getSubjects, getTopicsOverview } from "@/lib/practice";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { activeSprintOf, recentSprints } from "@/lib/sprint";

const ERR: Record<string, DictKey> = { active: "sprintErrActive", few: "sprintErrFew", topic: "sprintErrTopic" };

export default async function CuratorSprintPage(props: PageProps<"/curator/sprint">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") redirect("/curator");
  const { error } = await props.searchParams;
  const errKey = typeof error === "string" ? ERR[error] : undefined;

  const [active, recent, subjects] = await Promise.all([activeSprintOf(me.id), recentSprints(me.id, 5), getSubjects(lang)]);
  const topics = (await Promise.all(subjects.map((s) => getTopicsOverview(null, s.id, lang)))).flat();

  return (
    <>
      <Header lang={lang} path="/curator/sprint" />
      <main className="mx-auto max-w-3xl px-4 pb-10">
        <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{t(lang, "curatorTitle")}</h1>
        <CuratorTabs lang={lang} active="/curator/sprint" />

        {active && (
          <Link href={`/curator/sprint/${active.id}`} className="rise press card mt-5 flex items-center justify-between gap-3 border-2 border-pen p-4 hover:bg-paper" style={{ animationDelay: "60ms" }}>
            <span className="font-semibold">{t(lang, "sprintBanner")}</span>
            <span aria-hidden>›</span>
          </Link>
        )}

        <form action={createSprintAction} className="rise card mt-5 space-y-4 p-4" style={{ animationDelay: "120ms" }}>
          <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "sprintTabTitle")}</h2>
          <p className="text-sm leading-snug text-ink-soft">{t(lang, "sprintNewDesc")}</p>
          <label className="block">
            <span className="label">{t(lang, "hwTopic")}</span>
            <select name="topicId" required defaultValue="" className="field">
              <option value="" disabled>
                {t(lang, "matchPick")}
              </option>
              {topics.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.name}
                </option>
              ))}
            </select>
          </label>
          {errKey && (
            <p className="rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
              {t(lang, errKey)}
            </p>
          )}
          <button className="btn btn-primary press w-full sm:w-auto">{t(lang, "sprintStart")}</button>
        </form>

        <section className="rise mt-6" style={{ animationDelay: "240ms" }}>
          <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "sprintPast")}</h2>
          {recent.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t(lang, "sprintNone")}</p>
          ) : (
            <ul className="card mt-3 divide-y divide-rule">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/curator/sprint/${r.id}`} className="press flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-paper">
                    <span className="font-semibold">{lang === "kz" ? r.topicKz : r.topicRu}</span>
                    <span className="text-sm text-muted">{formatDateTime(r.startedAt, lang)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
