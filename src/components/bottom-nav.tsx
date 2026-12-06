"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type DictKey, type Lang } from "@/lib/i18n";
import { IconBook, IconChart, IconFormula, IconHome, IconInfo, IconUser, IconUsers } from "./icons";

export type Account = "guest" | "student" | "curator";

export type NavItem = { href: string; key: DictKey; Icon: (p: { className?: string }) => React.ReactNode; match: (p: string) => boolean };

/** Пункты меню по роли: общие для нижней панели, строки под шапкой и боковой колонки */
export function navItems(account: Account): NavItem[] {
  const list: (NavItem | null)[] = [
    // У гостя «Главная» — это витрина (/), поэтому /school тоже подсвечивает её, а отдельного пункта «О школе» нет
    { href: "/", key: "navHome", Icon: IconHome, match: (p: string) => p === "/" || p.startsWith("/school") || p.startsWith("/s/") || p.startsWith("/review") },
    { href: "/course", key: "navCourse", Icon: IconBook, match: (p: string) => p.startsWith("/course") },
    { href: "/formulas", key: "navFormulas", Icon: IconFormula, match: (p: string) => p.startsWith("/formulas") },
    account === "curator"
      ? { href: "/curator", key: "navCurator", Icon: IconUsers, match: (p: string) => p.startsWith("/curator") || p.startsWith("/rating") }
      : account === "guest"
        ? null
        : { href: "/progress", key: "navProgress", Icon: IconChart, match: (p: string) => p.startsWith("/progress") || p.startsWith("/result") || p.startsWith("/rating") },
    {
      href: account === "guest" ? "/register" : "/me",
      key: "navMe",
      Icon: IconUser,
      match: (p: string) => p.startsWith("/me") || p.startsWith("/login") || p.startsWith("/register"),
    },
  ];
  return list.filter((it): it is NavItem => it !== null);
}

/** Нижнее меню на телефоне: плавающая панель, активная вкладка — плашка, которая перескакивает с пружиной. Во время теста скрыто. */
export function BottomNav({ lang, account, attention }: { lang: Lang; account: Account; attention?: boolean }) {
  const path = usePathname();
  if (path.startsWith("/practice") || path.startsWith("/exam/") || path.startsWith("/admin") || path.startsWith("/plan/diagnostic")) return null;
  const list = navItems(account);
  const activeIdx = list.findIndex((it) => it.match(path));
  return (
    <nav className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 sm:hidden">
      <ul
        className="relative mx-auto grid max-w-md rounded-[24px] border border-rule bg-sheet/85 p-1.5 backdrop-blur-xl"
        style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
      >
        {activeIdx >= 0 && (
          <span
            aria-hidden
            className="absolute top-1.5 bottom-1.5 rounded-[18px] bg-law transition-[left] duration-500 ease-[cubic-bezier(.3,1.4,.5,1)]"
            style={{ width: "calc((100% - 12px) / 5)", left: `calc(6px + ${activeIdx} * (100% - 12px) / 5)` }}
          />
        )}
        {list.map(({ href, key, Icon, match }) => {
          const active = match(path);
          // Точка: у ученика — на «Главной» (там уведомления), у куратора — на «Учениках» (там сообщения)
          const dot = attention && (account === "student" ? key === "navHome" : account === "curator" ? key === "navCurator" : false);
          return (
            <li key={key} className="relative">
              <Link
                href={href}
                className={`relative flex flex-col items-center gap-0.5 rounded-[18px] py-1.5 text-[0.68rem] font-semibold transition-colors ${active ? "text-on-accent" : "text-muted"}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-[22px] w-[22px]" />
                {t(lang, key)}
                {dot && (
                  <span className="absolute top-1 left-1/2 ml-2.5 h-2 w-2 rounded-full bg-pen">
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
    <nav className={`mx-auto hidden ${wide ? "max-w-5xl" : "max-w-3xl"} px-4 sm:block lg:hidden`}>
      <ul className="flex gap-1 rounded-2xl border border-rule bg-sheet p-1">
        {navItems(account).map(({ href, key, Icon, match }) => {
          const active = match(path);
          return (
            <li key={key}>
              <Link
                href={href}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
                  active ? "bg-law text-on-accent" : "text-muted hover:text-ink"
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
