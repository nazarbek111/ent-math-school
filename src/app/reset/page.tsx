import { resetPassword } from "@/app/auth-actions";
import { Header } from "@/components/header";
import { t, type DictKey } from "@/lib/i18n";
import { getLang } from "@/lib/request-context";

const ERRORS: Record<string, DictKey> = { invalid: "resetInvalid", short: "errShortPassword" };

export default async function ResetPage(props: PageProps<"/reset">) {
  const lang = await getLang();
  const { token, error } = await props.searchParams;
  const tok = typeof token === "string" ? token : "";
  const errKey = typeof error === "string" ? (ERRORS[error] ?? null) : null;
  const usable = tok.length > 0 && error !== "invalid";

  return (
    <>
      <Header lang={lang} path="/reset" />
      <main className="mx-auto max-w-sm px-4">
        <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight">{t(lang, "resetTitle")}</h1>
        {!usable ? (
          <p className="mt-4 rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
            {t(lang, "resetInvalid")}
          </p>
        ) : (
          <form action={resetPassword} className="mt-4 space-y-4">
            <p className="text-ink-soft">{t(lang, "resetBody")}</p>
            <input type="hidden" name="token" value={tok} />
            <label className="block">
              <span className="label">{t(lang, "fieldNewPassword")}</span>
              <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={200} className="field" />
            </label>
            {errKey && (
              <p className="rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
                {t(lang, errKey)}
              </p>
            )}
            <button className="btn btn-primary w-full">{t(lang, "resetCta")}</button>
          </form>
        )}
      </main>
    </>
  );
}
