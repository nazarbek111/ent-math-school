import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";

const TABS = [
  { href: "/curator", key: "navCurator" },
  { href: "/curator/homework", key: "tabHomework" },
  { href: "/curator/live", key: "tabLive" },
  { href: "/curator/sprint", key: "tabSprint" },
  { href: "/rating", key: "tabRating" },
] as const;

/** Разделы кабинета куратора. */
export function CuratorTabs({ lang, active }: { lang: Lang; active: (typeof TABS)[number]["href"] }) {
  return (
    <nav className="-mx-4 mt-4 overflow-x-auto px-4" aria-label={t(lang, "curatorTitle")}>
      <ul className="flex gap-2">
        {TABS.map((tab) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={tab.href === active ? "page" : undefined}
              className={`flex min-h-10 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap ${
                tab.href === active ? "bg-law text-on-accent" : "press border border-rule bg-sheet text-muted hover:text-ink"
              }`}
            >
              {t(lang, tab.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
