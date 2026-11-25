import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { deleteMyData, linkCurator, logout, logoutAll, resendVerification, unlinkCurator } from "@/app/auth-actions";
import { Header } from "@/components/header";
import { db, schema } from "@/lib/db";
import { mailEnabled } from "@/lib/mail";
import { formatDateTime, t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { markNotesRead, notesForStudent } from "@/lib/school";

export default async function MePage(props: PageProps<"/me">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/register");
  const { error, linked, welcome, pending, verified, resent } = await props.searchParams;
  const mail = mailEnabled();
  const needVerify = mail && !me.emailVerified;

  const notes = me.role === "student" ? await notesForStudent(me.id) : [];
  // Открыл профиль — сообщения прочитаны (в списке ниже непрочитанные ещё выделены)
  if (notes.some((n) => n.unread)) await markNotesRead(me.id);

  const [curator] = me.curatorId
    ? await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, me.curatorId)).limit(1)
    : [];

  return (
    <>
      <Header lang={lang} path="/me" />
      <main className="mx-auto max-w-xl px-4">
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{me.name}</h1>
        <p className="mt-1 text-ink-soft">
          {me.email} · {t(lang, me.role === "curator" ? "roleCurator" : "roleStudent")}
        </p>
        {welcome && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "welcome")}</p>}
        {verified && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "verifyDone")}</p>}
        {pending && needVerify && <p className="mt-3 rounded-xl bg-pending-tint px-3 py-2 text-sm text-pending">{t(lang, "welcomeVerify")}</p>}
        {needVerify && (
          <section className="mt-4 rounded-xl bg-pending-tint px-4 py-3 text-sm text-pending">
            <p>{t(lang, "verifyBanner", { email: me.email ?? "" })}</p>
            {resent && <p className="mt-2 font-medium">{t(lang, "resentDone")}</p>}
            {error === "rate" && <p className="mt-2 font-medium">{t(lang, "errRate")}</p>}
            <form action={resendVerification} className="mt-2">
              <button className="min-h-11 font-semibold underline underline-offset-4">{t(lang, "resendCta")}</button>
            </form>
          </section>
        )}

        {me.role === "curator" ? (
          <section className="card mt-5 p-4">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "curatorCodeTitle")}</h2>
            <div className="mt-3 inline-block rounded-xl border-2 border-law px-4 py-2 font-serif text-2xl font-bold tracking-[0.18em] text-law tabular-nums">
              {me.curatorCode}
            </div>
            <p className="mt-3 text-sm text-ink-soft">{t(lang, "curatorCodeHint")}</p>
            <Link href="/curator" className="btn btn-primary mt-4 w-full sm:w-auto">
              {t(lang, "openCurator")}
            </Link>
          </section>
        ) : (
          <section className="card mt-5 p-4">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "myCurator")}</h2>
            {linked && <p className="mt-2 text-sm text-good">{t(lang, "linked")}</p>}
            {curator ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-lg font-medium">{curator.name}</span>
                <form action={unlinkCurator}>
                  <button className="min-h-11 text-sm text-ink-soft underline underline-offset-4">{t(lang, "unlinkCta")}</button>
                </form>
              </div>
            ) : needVerify ? (
              <p className="mt-2 text-sm text-ink-soft">{t(lang, "verifyFirst")}</p>
            ) : (
              <>
                <p className="mt-2 text-sm text-ink-soft">{t(lang, "noCurator")}</p>
                <form action={linkCurator} className="mt-3 flex gap-2">
                  <input name="curatorCode" required maxLength={20} placeholder="K7P2QX" className="field uppercase" autoComplete="off" />
                  <button className="btn btn-primary shrink-0">{t(lang, "linkCta")}</button>
                </form>
                {error === "bad_code" && <p className="mt-2 text-sm text-bad">{t(lang, "errBadCode")}</p>}
                {error === "verify_first" && <p className="mt-2 text-sm text-bad">{t(lang, "verifyFirst")}</p>}
              </>
            )}
          </section>
        )}

        {me.role === "student" && (
          <section id="notes" className="mt-5 scroll-mt-6">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "notesTitle")}</h2>
            {notes.length === 0 ? (
              <p className="mt-2 text-ink-soft">{t(lang, "notesEmpty")}</p>
            ) : (
              <ul className="graph-paper notebook-margin mt-3 divide-y divide-dashed divide-[var(--margin-line)] overflow-hidden rounded-2xl border border-rule">
                {notes.map((n) => (
                  <li key={n.id} className="py-3 pr-4 pl-16">
                    <p className="pen-note text-[1.35rem] whitespace-pre-line">{n.text}</p>
                    <p className="mt-1 text-sm text-muted">
                      {n.curator}, {formatDateTime(n.at, lang)}
                      {n.unread && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-pen align-middle" aria-label={t(lang, "noteUnread")} />}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <form action={logout} className="mt-4">
          <button className="btn btn-quiet w-full">{t(lang, "logout")}</button>
        </form>
        <form action={logoutAll} className="mt-2">
          <p className="text-center text-xs text-muted">{t(lang, "logoutAllHint")}</p>
          <button className="btn btn-quiet mt-1 w-full">{t(lang, "logoutAll")}</button>
        </form>

        <section className="mt-8 rounded-2xl border border-bad/30 p-4">
          <h2 className="font-semibold">{t(lang, "dataTitle")}</h2>
          <p className="mt-1 text-sm text-ink-soft">{t(lang, "dataBody")}</p>
          <form action={deleteMyData} className="mt-3 space-y-3">
            <label className="flex items-start gap-3 text-sm">
              <input name="confirm" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{t(lang, "deleteConfirm")}</span>
            </label>
            {error === "confirm" && <p className="text-sm text-bad">{t(lang, "errConfirm")}</p>}
            <button className="btn w-full border-[1.5px] border-bad text-bad">{t(lang, "deleteCta")}</button>
          </form>
          <p className="mt-3 text-xs text-muted">
            <Link href="/privacy" className="underline underline-offset-4">
              {t(lang, "privacyLink")}
            </Link>
          </p>
        </section>
      </main>
    </>
  );
}
