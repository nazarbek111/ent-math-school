"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type DictKey, type Lang } from "@/lib/i18n";
import { IconBook, IconChart, IconFormula, IconHome, IconInfo, IconUser, IconUsers } from "./icons";

export type Account = "guest" | "student" | "curator";

type Item = { href: string; key: DictKey; Icon: (p: { className?: string }) => React.ReactNode; match: (p: string) => boolean };

function items(account: Account): Item[] {
  return [
    { href: "/", key: "navHome", Icon: IconHome, match: (p: string) => p === "/" || p.startsWith("/s/") || p.startsWith("/review") },
    { href: "/course", key: "navCourse", Icon: IconBook, match: (p: string) => p.startsWith("/course") },
    { href: "/formulas", key: "navFormulas", Icon: IconFormula, match: (p: string) => p.startsWith("/formulas") },
    account === "curator"
      ? { href: "/curator", key: "navCurator", Icon: IconUsers, match: (p: string) => p.startsWith("/curator") || p.startsWith("/rating") }
      : account === "guest"
        ? { href: "/school", key: "navSchool", Icon: IconInfo, match: (p: string) => p.startsWith("/school") }
        : { href: "/progress", key: "navProgress", Icon: IconChart, match: (p: string) => p.startsWith("/progress") || p.startsWith("/result") || p.startsWith("/rating") },
    {
      href: account === "guest" ? "/register" : "/me",
      key: "navMe",
      Icon: IconUser,
      match: (p: string) => p.startsWith("/me") || p.startsWith("/login") || p.startsWith("/register"),
    },
  ];
}

/** Нижнее меню на телефоне. Во время теста скрыто — там своя панель с кнопкой. */
export function BottomNav({ lang, account, attention }: { lang: Lang; account: Account; attention?: boolean }) {
  const path = usePathname();
  if (path.startsWith("/practice") || path.startsWith("/exam/") || path.startsWith("/admin")) return null;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-sheet/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {items(account).map(({ href, key, Icon, match }) => {
          const active = match(path);
          // Точка: у ученика — на «Главной» (там уведомления), у куратора — на «Учениках» (там сообщения)
          const dot = attention && (account === "student" ? key === "navHome" : account === "curator" ? key === "navCurator" : false);
          return (
            <li key={key}>
              <Link
                href={href}
                className={`relative flex flex-col items-center gap-0.5 py-2 text-[0.7rem] font-medium ${active ? "text-ink" : "text-muted"}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-6 w-6" />
                {t(lang, key)}
                {dot && (
                  <span className="absolute top-1.5 left-1/2 ml-2.5 h-2 w-2 rounded-full bg-pen">
                    <span className="sr-only">{t(lang, "notifTitle")}</span>
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** То же меню для широкого экрана — строкой под шапкой. */
export function TopNav({ lang, account, wide }: { lang: Lang; account: Account; wide?: boolean }) {
  const path = usePathname();
  if (path.startsWith("/practice") || path.startsWith("/exam/")) return null;
  return (
    <nav className={`mx-auto hidden ${wide ? "max-w-5xl" : "max-w-3xl"} px-4 sm:block`}>
      <ul className="flex gap-1 border-b border-rule">
        {items(account).map(({ href, key, Icon, match }) => {
          const active = match(path);
          return (
            <li key={key}>
              <Link
                href={href}
                className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium ${
                  active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {t(lang, key)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
