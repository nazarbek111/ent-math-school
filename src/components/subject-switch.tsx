import Link from "next/link";
import { t, type DictKey, type Lang } from "@/lib/i18n";

/** Предметы для переключателя «Профиль / Грамотность» на главной и в курсе */
export const SUBJECT_TABS = [
  { id: "math", label: "subjectProfile" as DictKey },
  { id: "literacy", label: "subjectLiteracy" as DictKey },
] as const;

export type TabSubject = (typeof SUBJECT_TABS)[number]["id"];

/** Неизвестное или пустое значение параметра — профиль (как было раньше) */
export function parseTabSubject(raw: string | string[] | undefined): TabSubject {
  return raw === "literacy" ? "literacy" : "math";
}

export function SubjectSwitch({ lang, active, basePath }: { lang: Lang; active: TabSubject; basePath: string }) {
  return (
    <nav aria-label={t(lang, "subjectSwitchLabel")} className="mt-4 inline-flex rounded-xl border border-rule p-1">
      {SUBJECT_TABS.map((tab) => {
        const on = tab.id === active;
        return (
          <Link
            key={tab.id}
            href={`${basePath}?subject=${tab.id}`}
            aria-current={on ? "page" : undefined}
            className={`min-h-10 rounded-lg px-4 py-1.5 text-sm font-semibold ${on ? "bg-law text-on-ink" : "text-ink-soft hover:bg-paper"}`}
          >
            {t(lang, tab.label)}
          </Link>
        );
      })}
    </nav>
  );
}
