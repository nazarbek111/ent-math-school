import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";

/** Баннер «Идёт пятиминутка» для ученика. Без тарифа Pro ведёт на тарифы, а не в задания. */
export function SprintBanner({ lang, id, pro }: { lang: Lang; id: string; pro: boolean }) {
  return (
    <div className="mx-auto max-w-3xl px-4">
      <Link
        href={pro ? `/sprint/${id}` : "/plans?feature=pro"}
        className="flex items-center justify-between gap-3 rounded-xl border-2 border-pen bg-sheet px-4 py-3 hover:bg-paper"
      >
        <span className="min-w-0">
          <span className="block font-semibold">{t(lang, "sprintBanner")}</span>
          {!pro && <span className="block text-sm text-ink-soft">{t(lang, "sprintBannerPro")}</span>}
        </span>
        <span className="shrink-0 text-sm font-semibold underline underline-offset-4">{pro ? t(lang, "sprintBannerGo") : t(lang, "plansPageTitle")}</span>
      </Link>
    </div>
  );
}
