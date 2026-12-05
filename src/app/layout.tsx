import type { Metadata, Viewport } from "next";
import { ClientErrorReporter } from "@/components/client-error-reporter";
import "./globals.css";
import { BottomNav } from "@/components/bottom-nav";
import { Footer } from "@/components/footer";
import { t } from "@/lib/i18n";
import { getCurrentUser, getLang, getTheme } from "@/lib/request-context";
import { listNotifications } from "@/lib/school";

export const metadata: Metadata = {
  title: "ENT Math AI — ҰБТ / ЕНТ математика",
  description: "Подготовка к ЕНТ по профильной математике: задачи с разбором, ИИ-объяснение ошибок, кабинет куратора, пробники.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0b0c10" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0c10" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, theme, me] = await Promise.all([getLang(), getTheme(), getCurrentUser()]);
  const account = !me?.registered ? "guest" : me.role;
  // Точка в меню: есть что-то, требующее внимания (сообщение, домашка, эфир)
  const attention = me?.registered ? (await listNotifications(me, lang)).some((n) => n.attention) : false;
  return (
    <html lang={lang === "kz" ? "kk" : "ru"} data-theme={theme === "system" ? undefined : theme}>
      <body className="min-h-dvh">
        <ClientErrorReporter />
        {children}
        <Footer text={t(lang, "footer")} />
        <BottomNav lang={lang} account={account} attention={attention} />
      </body>
    </html>
  );
}
