"use client";

import Link from "next/link";
import { useEffect } from "react";
import { DEFAULT_LANG, LANGS, t, type Lang } from "@/lib/i18n";
import { reportClientError } from "@/lib/client-report";

/** Имя cookie языка — то же, что LANG_COOKIE в request-context (тот модуль серверный). */
const LANG_COOKIE_NAME = "lang";

/** Ошибка при отрисовке страницы. Язык — из cookie lang (клиент не знает его иначе). */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);
  const match = typeof document !== "undefined" ? document.cookie.match(new RegExp(`(?:^|; )${LANG_COOKIE_NAME}=([^;]+)`)) : null;
  const lang: Lang = match && (LANGS as string[]).includes(match[1]) ? (match[1] as Lang) : DEFAULT_LANG;
  return (
    <main className="mx-auto max-w-2xl px-4 pt-12">
      <p className="font-serif text-6xl font-semibold text-muted tabular-nums">500</p>
      <h1 className="mt-2 font-serif text-3xl font-semibold">{t(lang, "errorPageTitle")}</h1>
      <p className="mt-3 text-ink-soft">{t(lang, "errorPageBody")}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => reset()} className="btn btn-primary">
          {t(lang, "errorRetry")}
        </button>
        <Link href="/" className="btn btn-quiet">
          {t(lang, "home")}
        </Link>
      </div>
    </main>
  );
}
