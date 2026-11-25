import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/auth-actions";
import { Header } from "@/components/header";
import { mailEnabled } from "@/lib/mail";
import { t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";

const ERRORS = { bad: "errBad", rate: "errRate" } as const;

export default async function LoginPage(props: PageProps<"/login">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (me?.registered) redirect(me.role === "curator" ? "/curator" : "/me");
  const { error, next, reset, loggedOut, verified } = await props.searchParams;
  const errKey = typeof error === "string" && error in ERRORS ? ERRORS[error as keyof typeof ERRORS] : null;
  const mail = mailEnabled();

  return (
    <>
      <Header lang={lang} path="/login" />
      <main className="mx-auto max-w-sm px-4">
        <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight">{t(lang, "loginTitle")}</h1>
        {next && !errKey && <p className="mt-3 rounded-xl bg-pending-tint px-3 py-2 text-sm text-pending">{t(lang, "sessionExpired")}</p>}
        {reset && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "loginReset")}</p>}
        {loggedOut && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "loggedOut")}</p>}
        {verified && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "loginVerified")}</p>}
        <form action={login} className="mt-5 space-y-4">
          <label className="block">
            <span className="label">{t(lang, "fieldEmail")}</span>
            <input name="email" type="email" autoComplete="email" required className="field" />
          </label>
          <label className="block">
            <span className="label">{t(lang, "fieldPassword")}</span>
            <input name="password" type="password" autoComplete="current-password" required minLength={8} className="field" />
          </label>
          {errKey && (
            <p className="rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
              {t(lang, errKey)}
            </p>
          )}
          <button className="btn btn-primary w-full">{t(lang, "loginCta")}</button>
        </form>
        <p className="mt-3 text-sm text-ink-soft">
          {mail ? (
            <Link href="/forgot" className="font-semibold text-ink underline underline-offset-4">
              {t(lang, "forgotLink")}
            </Link>
          ) : (
            t(lang, "noMailReset")
          )}
        </p>
        <p className="mt-5 text-ink-soft">
          {t(lang, "noAccount")}{" "}
          <Link href="/register" className="font-semibold text-ink underline underline-offset-4">
            {t(lang, "registerCta")}
          </Link>
        </p>
      </main>
    </>
  );
}
