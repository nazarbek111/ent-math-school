import type { FeedbackView } from "@/lib/practice";
import { t, type Lang } from "@/lib/i18n";

function formatDate(iso: string, lang: Lang) {
  return new Date(iso + "T00:00:00").toLocaleDateString(lang === "kz" ? "kk-KZ" : "ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Блок «откуда это»: ключевая формула как печать, источник и честный статус проверки одной строкой. */
export function SourceNote({ source, lang }: { source: FeedbackView["source"]; lang: Lang }) {
  return (
    <div className="mt-4 space-y-3 border-t border-rule pt-4">
      {source.legalRef && (
        <div className="stamp inline-block rounded-md border-2 border-law px-3 py-1.5 text-law">
          <div className="text-xs font-medium opacity-80">{t(lang, "norm")}</div>
          <div className="font-serif text-[0.95rem] font-semibold">{source.legalRef}</div>
        </div>
      )}
      {/* Источник и статус проверки — одной тихой строкой: это справка, а не главное на экране.
          Служебная заметка для проверяющего (reviewNote) ученику не показывается. */}
      <p className="text-xs leading-relaxed text-muted">
        {t(lang, "source")}:{" "}
        {source.url ? (
          <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            {source.title}
          </a>
        ) : (
          source.title
        )}
        {" · "}
        {source.verifiedAt ? (
          <span className="text-good">
            {t(lang, "verifiedOn")}: {formatDate(source.verifiedAt, lang)}
          </span>
        ) : (
          <span>{t(lang, "notVerified")}</span>
        )}
      </p>
    </div>
  );
}
