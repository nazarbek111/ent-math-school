import Link from "next/link";
import { recordVisit } from "@/lib/analytics";
import { setLang, setTheme } from "@/app/actions";
import { P_DAYS, plural, t, type Lang } from "@/lib/i18n";
import { getCurrentUser, getTheme, type Theme } from "@/lib/request-context";
import { can } from "@/lib/plans";
import { activeSprintForStudent } from "@/lib/sprint";
import { listNotifications } from "@/lib/school";
import { examCountdown } from "@/lib/study-plan";
import { getTier } from "@/lib/subscriptions";
import { TopNav } from "./bottom-nav";
import { SprintBanner } from "./sprint-banner";
import { IconBell, IconMoon, IconSun } from "./icons";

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
  // Обратный отсчёт до ЕНТ (только ученику) и колокольчик с точкой, если есть что-то важное
  const countdown = me?.registered && me.role === "student" ? await examCountdown(me.id) : null;
  const attention = me?.registered ? (await listNotifications(me, lang)).some((n) => n.attention) : false;
  const ThemeIcon = theme === "dark" ? IconMoon : IconSun;
  return (
    <>
      <header className={`mx-auto flex ${wide ? "max-w-5xl" : "max-w-3xl"} items-center justify-between gap-2 px-4 pt-4 pb-2`}>
        {back ? (
          <Link href={back} className="press flex min-h-11 items-center gap-1.5 rounded-2xl border border-rule bg-sheet px-3.5 text-sm font-medium text-ink-soft hover:text-ink">
            <span aria-hidden>←</span> {title ?? t(lang, "back")}
          </Link>
        ) : (
          // На широком экране логотип и название — в боковой колонке, здесь не дублируем
          <Link href="/" className="flex items-center gap-2 font-serif text-lg font-semibold tracking-tight lg:hidden">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-law font-serif text-base font-bold text-on-accent" aria-hidden>
              Σ
            </span>
            <span className="sr-only sm:not-sr-only">{t(lang, "appName")}</span>
          </Link>
        )}
        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {countdown && (
            <Link
              href={countdown.daysLeft === null ? "/plan#dates-title" : "/plan"}
              className={`press ${back ? "hidden sm:flex" : "flex"} min-h-11 items-center gap-2 rounded-2xl border border-rule bg-sheet px-3.5 text-sm font-semibold whitespace-nowrap text-ink hover:border-ink-soft`}
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-progress" aria-hidden />
              {countdown.daysLeft === null ? (
                <>
                  <span className="sm:hidden">{t(lang, "chipNoDateShort")}</span>
                  <span className="hidden sm:inline">{t(lang, "chipNoDate")}</span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">{t(lang, "chipDaysShort", { n: countdown.daysLeft })}</span>
                  <span className="hidden sm:inline">{t(lang, "chipDaysLeft", { n: countdown.daysLeft, w: plural(lang, countdown.daysLeft, P_DAYS) })}</span>
                </>
              )}
            </Link>
          )}
          {me?.registered && (
            <Link
              href="/notifications"
              aria-label={t(lang, "notifTitle")}
              className="press relative grid h-11 w-11 place-items-center rounded-2xl border border-rule bg-sheet text-ink-soft hover:text-ink"
            >
              <IconBell className="h-5 w-5" />
              {attention && <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-pen" aria-hidden />}
            </Link>
          )}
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
            <button className="press h-11 rounded-2xl border border-rule bg-sheet px-3 text-sm font-medium hover:border-ink-soft sm:px-3.5">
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
