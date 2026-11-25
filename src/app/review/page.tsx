import Link from "next/link";
import { startAttempt } from "@/app/actions";
import { Header } from "@/components/header";
import { P_QUESTIONS, plural, t } from "@/lib/i18n";
import { getDueReviewCount } from "@/lib/practice";
import { getUserId, getLang } from "@/lib/request-context";

export default async function ReviewPage() {
  const lang = await getLang();
  const due = await getDueReviewCount(await getUserId());

  return (
    <>
      <Header lang={lang} back="/" path="/review" />
      <main className="mx-auto max-w-2xl px-4">
        <h1 className="mt-2 font-serif text-3xl font-semibold">{t(lang, "reviewDue")}</h1>
        {due > 0 ? (
          <form action={startAttempt} className="mt-5">
            <input type="hidden" name="mode" value="review" />
            <p className="text-lg">
              {due} {plural(lang, due, P_QUESTIONS)}
            </p>
            <button className="btn btn-primary mt-4 w-full sm:w-auto">{t(lang, "reviewStart")}</button>
          </form>
        ) : (
          <>
            <p className="mt-4 max-w-[60ch] text-ink-soft">{t(lang, "reviewEmpty")}</p>
            <Link href="/" className="btn btn-quiet mt-5">
              {t(lang, "home")}
            </Link>
          </>
        )}
      </main>
    </>
  );
}
