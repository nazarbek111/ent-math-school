import Link from "next/link";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/request-context";

export default async function NotFound() {
  const lang = await getLang();
  return (
    <main className="mx-auto max-w-2xl px-4 pt-16">
      <h1 className="font-serif text-3xl font-semibold">{t(lang, "notFound")}</h1>
      <Link href="/" className="btn btn-primary mt-6">
        {t(lang, "home")}
      </Link>
    </main>
  );
}
