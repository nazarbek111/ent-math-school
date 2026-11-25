import { notFound } from "next/navigation";
import { requestPasswordReset } from "@/app/auth-actions";
import { Header } from "@/components/header";
import { mailEnabled } from "@/lib/mail";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/request-context";

/** Страница есть только если почта подключена (RESEND_API_KEY). Иначе сброс — через админа. */
export default async function ForgotPage(props: PageProps<"/forgot">) {
  if (!mailEnabled()) notFound();
  const lang = await getLang();
  const { sent } = await props.searchParams;

  return (
    <>
      <Header lang={lang} path="/forgot" />
      <main className="mx-auto max-w-sm px-4">
        <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight">{t(lang, "forgotTitle")}</h1>
        <p className="mt-3 text-ink-soft">{t(lang, "forgotBody")}</p>
        {sent ? (
          <p className="mt-5 rounded-xl bg-good-tint px-3 py-2 text-sm text-good" role="status">
            {t(lang, "forgotSent")}
          </p>
        ) : (
          <form action={requestPasswordReset} className="mt-5 space-y-4">
            <label className="block">
              <span className="label">{t(lang, "fieldEmail")}</span>
              <input name="email" type="email" autoComplete="email" required className="field" />
            </label>
            <button className="btn btn-primary w-full">{t(lang, "forgotCta")}</button>
          </form>
        )}
      </main>
    </>
  );
}
