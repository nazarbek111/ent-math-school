import type { FeedbackView } from "@/lib/practice";
import { t, type Lang } from "@/lib/i18n";

function formatDate(iso: string, lang: Lang) {
  return new Date(iso + "T00:00:00").toLocaleDateString(lang === "kz" ? "kk-KZ" : "ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Блок «откуда это»: норма права как печать, источник, честный статус проверки. */
export function SourceNote({ source, lang }: { source: FeedbackView["source"]; lang: Lang }) {
  return (
    <div className="mt-4 space-y-3 border-t border-rule pt-4">
      {source.legalRef && (
        <div className="stamp inline-block rounded-md border-2 border-law px-3 py-1.5 text-law">
          <div className="text-xs font-medium opacity-80">{t(lang, "norm")}</div>
          <div className="font-serif text-[0.95rem] font-semibold">{source.legalRef}</div>
        </div>
      )}
      <div className="text-sm">
        <span className="text-muted">{t(lang, "source")}: </span>
        {source.url ? (
          <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            {source.title}
          </a>
        ) : (
          <span>{source.title}</span>
        )}
      </div>
      {source.verifiedAt ? (
        <div className="text-sm text-good">
          {t(lang, "verifiedOn")}: {formatDate(source.verifiedAt, lang)}
        </div>
      ) : (
        <div className="rounded-lg bg-pending-tint px-3 py-2 text-sm text-pending">
          <div className="font-semibold">{t(lang, "notVerified")}</div>
          {source.reviewNote && (
            <div className="mt-0.5">
              {t(lang, "reviewNoteLabel")}: {source.reviewNote}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
