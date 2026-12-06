import type { Metadata, Viewport } from "next";
import { ClientErrorReporter } from "@/components/client-error-reporter";
import "./globals.css";
import { BottomNav } from "@/components/bottom-nav";
import { Footer } from "@/components/footer";
import { Sidebar } from "@/components/sidebar";
import { P_POINTS, plural, t } from "@/lib/i18n";
import { getCurrentUser, getLang, getTheme } from "@/lib/request-context";
import { listNotifications } from "@/lib/school";
import { examCountdown } from "@/lib/study-plan";

export const metadata: Metadata = {
  title: "ENT Math AI — ҰБТ / ЕНТ математика",
  description: "Подготовка к ЕНТ по профильной математике: задачи с разбором, ИИ-объяснение ошибок, кабинет куратора, пробники.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#6c4ce2" },
    { media: "(prefers-color-scheme: dark)", color: "#6c4ce2" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, theme, me] = await Promise.all([getLang(), getTheme(), getCurrentUser()]);
  const account = !me?.registered ? "guest" : me.role;
  // Точка в меню: есть что-то, требующее внимания (сообщение, домашка, эфир)
  const attention = me?.registered ? (await listNotifications(me, lang)).some((n) => n.attention) : false;
  // Строка про цель в боковой колонке — только у ученика (у гостя и куратора плана нет)
  const countdown = me?.registered && me.role === "student" ? await examCountdown(me.id) : null;
  const goalLine =
    countdown?.targetScore != null
      ? t(lang, "sidebarGoalScore", { n: countdown.targetScore, w: plural(lang, countdown.targetScore, P_POINTS) })
      : null;
  return (
    <html lang={lang === "kz" ? "kk" : "ru"} data-theme={theme === "system" ? undefined : theme}>
      <body className="min-h-dvh">
        <ClientErrorReporter />
        <Sidebar lang={lang} account={account} attention={attention} name={me?.registered ? (me.name ?? null) : null} goalLine={goalLine} />
        {/* На широком экране контент сдвинут вправо на ширину боковой колонки (240px) */}
        <div className="lg:pl-60">
          {children}
          <Footer text={t(lang, "footer")} />
        </div>
        <BottomNav lang={lang} account={account} attention={attention} />
      </body>
    </html>
  );
}
