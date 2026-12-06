"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItems, type Account } from "./bottom-nav";
import { t, type Lang } from "@/lib/i18n";

/**
 * Боковая колонка на широком экране (≥1024px): логотип, навигация списком, внизу — цель и профиль.
 * Активный пункт — фиолетовая плашка с белым текстом и иконкой; неактивные — серые. На телефоне скрыта, работает нижнее меню.
 */
export function Sidebar({
  lang,
  account,
  attention,
  name,
  goalLine,
}: {
  lang: Lang;
  account: Account;
  attention: boolean;
  name: string | null;
  /** Строка про цель (например «72 балла») или null, если цели нет или это не ученик */
  goalLine: string | null | undefined;
}) {
  const path = usePathname();
  if (path.startsWith("/practice") || path.startsWith("/exam/") || path.startsWith("/admin") || path.startsWith("/plan/diagnostic")) return null;
  const initial = name?.trim().charAt(0).toUpperCase() || "Σ";

  return (
    <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:overflow-y-auto bg-side text-side-ink">
      <Link href="/" className="flex items-center gap-2.5 px-6 pt-6 pb-6 font-serif text-lg font-bold tracking-tight rounded-lg focus-visible:outline-2 focus-visible:outline-side-focus">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-side-active font-serif text-base font-bold text-white" aria-hidden>
          Σ
        </span>
        <span>{t(lang, "appName")}</span>
      </Link>

      <nav aria-label={t(lang, "sidebarNav")} className="px-3">
        <ul className="space-y-1">
          {navItems(account).map(({ href, key, Icon, match }) => {
            const active = match(path);
            const dot = attention && (account === "student" ? key === "navHome" : account === "curator" ? key === "navCurator" : false);
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[0.95rem] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-side-focus ${
                    active ? "bg-side-active text-white" : "text-side-muted hover:text-side-ink"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span className="flex-1">{t(lang, key)}</span>
                  {dot && (
                    <span className="h-2 w-2 rounded-full bg-pen">
                      <span className="sr-only">{t(lang, "notifTitle")}</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-auto space-y-3 p-3 pt-6">
        {account === "guest" ? (
          <div className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
            <p className="text-sm font-semibold">{t(lang, "sidebarGuestTitle")}</p>
            <Link
              href="/register"
              className="btn btn-primary mt-3 min-h-11 w-full rounded-xl text-sm focus-visible:outline-2 focus-visible:outline-side-focus"
            >
              {t(lang, "registerCta")}
            </Link>
          </div>
        ) : account === "student" ? (
          <Link href="/plan" className="block rounded-2xl bg-white/5 p-4 ring-1 ring-white/10 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-side-focus">
            <span className="block text-xs font-medium text-side-muted">{t(lang, "statTarget")}</span>
            <span className="mt-1 block font-serif text-base font-bold">{goalLine ?? t(lang, "sidebarGoalNone")}</span>
          </Link>
        ) : null}

        {account !== "guest" && (
          <Link
            href="/me"
            className="flex items-center gap-3 rounded-2xl p-2.5 transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-side-focus"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-side-active text-sm font-bold text-white" aria-hidden>
              {initial}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{name ?? t(lang, "navMe")}</span>
              <span className="block text-xs text-side-muted">{t(lang, "navMe")}</span>
            </span>
          </Link>
        )}
      </div>
    </aside>
  );
}
