import Link from "next/link";
import { recordVisit } from "@/lib/analytics";
import { setLang, setTheme } from "@/app/actions";
import { t, type Lang } from "@/lib/i18n";
import { getCurrentUser, getTheme, type Theme } from "@/lib/request-context";
import { can } from "@/lib/plans";
import { activeSprintForStudent } from "@/lib/sprint";
import { getTier } from "@/lib/subscriptions";
import { TopNav } from "./bottom-nav";
import { SprintBanner } from "./sprint-banner";
import { IconMoon, IconSun } from "./icons";

// Светлая тема — по умолчанию («system» = светлая); переключатель: светлая ⇄ тёмная
const NEXT_THEME: Record<Theme, Theme> = { system: "dark", dark: "light", light: "dark" };
const THEME_LABEL = { system: "themeLight", dark: "themeDark", light: "themeLight" } as const;

export async function Header({ lang, back, path, title, wide }: { lang: Lang; back?: string; path: string; title?: string; wide?: boolean }) {
  const [theme, me] = await Promise.all([getTheme(), getCurrentUser()]);
  const account = !me?.registered ? "guest" : me.role;
  // Аналитика пилота: страница и заход за день (только для аккаунтов)
  if (me?.registered) await recordVisit(me.id, path);
  // Баннер пятиминутки — ученику своей группы, кроме самой пятиминутки
  const sprint =
    me?.registered && me.role === "student" && !path.startsWith("/sprint")
      ? await activeSprintForStudent({ id: me.id, role: me.role, curatorId: me.curatorId })
      : null;
  const sprintPro = sprint ? can(await getTier(me!.id), "pro") : false;
  const ThemeIcon = theme === "dark" ? IconMoon : IconSun;
  return (
    <>
      <header className={`mx-auto flex ${wide ? "max-w-5xl" : "max-w-3xl"} items-center justify-between gap-2 px-4 pt-4 pb-2`}>
        {back ? (
          <Link href={back} className="press flex min-h-11 items-center gap-1.5 rounded-2xl border border-rule bg-sheet px-3.5 text-sm font-medium text-ink-soft hover:text-ink">
            <span aria-hidden>←</span> {title ?? t(lang, "back")}
          </Link>
        ) : (
          <Link href="/" className="flex items-center gap-2 font-serif text-lg font-semibold tracking-tight">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-law font-serif text-base font-bold text-on-accent" aria-hidden>
              Σ
            </span>
            <span className="sr-only sm:not-sr-only">{t(lang, "appName")}</span>
          </Link>
        )}
        <div className="flex items-center gap-2">
          <form action={setTheme}>
            <input type="hidden" name="theme" value={NEXT_THEME[theme]} />
            <input type="hidden" name="back" value={path} />
            <button
              className="press grid h-11 w-11 place-items-center rounded-2xl border border-rule bg-sheet text-ink-soft hover:text-ink"
              aria-label={t(lang, THEME_LABEL[theme])}
              title={t(lang, THEME_LABEL[theme])}
            >
              <ThemeIcon className="h-5 w-5" />
            </button>
          </form>
          <form action={setLang}>
            <input type="hidden" name="lang" value={lang === "kz" ? "ru" : "kz"} />
            <input type="hidden" name="back" value={path} />
            <button className="press h-11 rounded-2xl border border-rule bg-sheet px-3.5 text-sm font-medium hover:border-ink-soft">
              {t(lang, "langSwitch")}
            </button>
          </form>
        </div>
      </header>
      {sprint && <SprintBanner lang={lang} id={sprint.id} pro={sprintPro} />}
      <TopNav lang={lang} account={account} wide={wide} />
    </>
  );
}
