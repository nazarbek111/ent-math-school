import Link from "next/link";
import { Header } from "@/components/header";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/request-context";

export default async function NotFound() {
  const lang = await getLang();
  return (
    <>
      <Header lang={lang} path="/not-found" />
      <main className="mx-auto max-w-2xl px-4 pt-12">
        <p className="font-serif text-6xl font-semibold text-muted tabular-nums">404</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold">{t(lang, "pageNotFoundTitle")}</h1>
        <p className="mt-3 text-ink-soft">{t(lang, "pageNotFoundBody")}</p>
        <Link href="/" className="btn btn-primary mt-6">
          {t(lang, "home")}
        </Link>
      </main>
    </>
  );
}
