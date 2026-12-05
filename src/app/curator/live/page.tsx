import { redirect } from "next/navigation";
import { createLiveAction, deleteLiveAction } from "@/app/school-actions";
import { CuratorTabs } from "@/components/curator-tabs";
import { Header } from "@/components/header";
import { formatDateTime, t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { upcomingLives } from "@/lib/school";

export default async function CuratorLivePage(props: PageProps<"/curator/live">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") redirect("/curator");
  const { error, created } = await props.searchParams;
  const list = await upcomingLives(me.id, 20);

  return (
    <>
      <Header lang={lang} path="/curator/live" />
      <main className="mx-auto max-w-3xl px-4">
        <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{t(lang, "curatorTitle")}</h1>
        <CuratorTabs lang={lang} active="/curator/live" />

        <form action={createLiveAction} className="rise card mt-5 space-y-4 p-4" style={{ animationDelay: "60ms" }}>
          <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "liveNew")}</h2>
          <label className="block">
            <span className="label">{t(lang, "liveTitleField")}</span>
            <input name="title" required minLength={3} maxLength={80} className="field" placeholder={t(lang, "liveTitlePh")} />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="label">{t(lang, "liveDate")}</span>
              <input type="date" name="date" required className="field" />
            </label>
            <label className="block">
              <span className="label">{t(lang, "liveTime")}</span>
              <input type="time" name="time" required defaultValue="19:00" className="field" />
            </label>
          </div>
          <label className="block">
            <span className="label">{t(lang, "liveUrl")}</span>
            <input name="url" type="url" required pattern="https://.*" className="field" placeholder="https://meet.google.com/…" />
          </label>
          {error && (
            <p className="rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
              {t(lang, "liveErr")}
            </p>
          )}
          {created && <p className="text-sm text-good">{t(lang, "liveCreated")}</p>}
          <button className="btn btn-primary press w-full sm:w-auto">{t(lang, "liveCreate")}</button>
        </form>

        <section className="rise mt-6" style={{ animationDelay: "180ms" }}>
          <h2 className="font-serif text-xl font-bold tracking-tight">{t(lang, "liveUpcoming")}</h2>
          {list.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t(lang, "liveEmpty")}</p>
          ) : (
            <ul className="card mt-3 divide-y divide-rule">
              {list.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <span>
                    <span className="block font-bold tracking-tight">{l.title}</span>
                    <span className="text-sm text-muted">{formatDateTime(l.startsAt, lang)}</span>
                  </span>
                  <form action={deleteLiveAction}>
                    <input type="hidden" name="id" value={l.id} />
                    <button className="min-h-10 text-sm text-muted underline underline-offset-4 hover:text-bad">{t(lang, "delete")}</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
