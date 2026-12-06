import Link from "next/link";
import { t, type DictKey, type Lang } from "@/lib/i18n";

/** Предметы для переключателя «Профиль / Грамотность» на главной и в курсе */
export const SUBJECT_TABS = [
  { id: "math", label: "subjectProfile" as DictKey, short: "subjectProfileShort" as DictKey },
  { id: "literacy", label: "subjectLiteracy" as DictKey, short: "subjectLiteracy" as DictKey },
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
            className={`min-h-10 rounded-xl px-4 py-1.5 text-sm font-semibold transition-colors ${on ? "bg-law text-on-accent" : "text-ink-soft hover:text-ink"}`}
          >
            {/* На телефоне — короткое название, чтобы переключатель влез в ширину */}
            <span className="sm:hidden">{t(lang, tab.short)}</span>
            <span className="hidden sm:inline">{t(lang, tab.label)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
