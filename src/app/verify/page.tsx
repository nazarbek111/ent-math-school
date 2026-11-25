import { verifyEmail } from "@/app/auth-actions";
import { Header } from "@/components/header";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/request-context";

/** Подтверждение — кнопкой (POST), а не сразу по GET: почтовые сканеры не должны сжигать ссылку. */
export default async function VerifyPage(props: PageProps<"/verify">) {
  const lang = await getLang();
  const { token, error } = await props.searchParams;
  const tok = typeof token === "string" ? token : "";

  return (
    <>
      <Header lang={lang} path="/verify" />
      <main className="mx-auto max-w-sm px-4">
        <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight">{t(lang, "verifyTitle")}</h1>
        {!tok || error ? (
          <p className="mt-4 rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
            {t(lang, "verifyInvalid")}
          </p>
        ) : (
          <form action={verifyEmail} className="mt-4 space-y-4">
            <p className="text-ink-soft">{t(lang, "verifyBody")}</p>
            <input type="hidden" name="token" value={tok} />
            <button className="btn btn-primary w-full">{t(lang, "verifyCta")}</button>
          </form>
        )}
      </main>
    </>
  );
}
