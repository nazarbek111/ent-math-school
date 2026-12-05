import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { Header } from "@/components/header";
import { P_QUESTIONS, plural, t } from "@/lib/i18n";
import { getDueReviewCount } from "@/lib/practice";
import { getUserId, getLang } from "@/lib/request-context";
import { Mascot } from "@/components/mascot";

export default async function ReviewPage() {
  const lang = await getLang();
  const due = await getDueReviewCount(await getUserId());

  return (
    <>
      <Header lang={lang} back="/" path="/review" />
      <main className="mx-auto max-w-2xl px-4">
        <h1 className="rise mt-2 font-serif text-3xl font-bold tracking-tight">{t(lang, "reviewDue")}</h1>
        {due > 0 ? (
          <form action={startAttempt} className="mt-5">
            <input type="hidden" name="mode" value="review" />
            <p className="text-lg">
              {due} {plural(lang, due, P_QUESTIONS)}
            </p>
            <button className="btn btn-primary press mt-4 w-full sm:w-auto">{t(lang, "reviewStart")}</button>
          </form>
        ) : (
          <>
            <div className="rise mt-4 flex items-center gap-4" style={{ animationDelay: "120ms" }}>
              <Mascot mood="happy" size={64} />
              <p className="max-w-[60ch] text-ink-soft">{t(lang, "reviewEmpty")}</p>
            </div>
            <Link href="/" className="btn btn-quiet mt-5">
              {t(lang, "home")}
            </Link>
          </>
        )}
      </main>
    </>
  );
}
