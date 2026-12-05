import Link from "next/link";
import { redirect } from "next/navigation";
import { CuratorTabs } from "@/components/curator-tabs";
import { Header } from "@/components/header";
import { t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { weeklyRating } from "@/lib/school";
import { can } from "@/lib/plans";
import { getTier } from "@/lib/subscriptions";

export default async function RatingPage() {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/register");
  const groupOf = me.role === "curator" ? me.id : me.curatorId;
  const rows = groupOf ? await weeklyRating(groupOf, me.id) : [];
  const top = rows[0]?.points || 1;

  return (
    <>
      <Header lang={lang} path="/rating" back={me.role === "curator" ? undefined : "/"} />
      <main className="mx-auto max-w-3xl px-4">
        <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{me.role === "curator" ? t(lang, "curatorTitle") : t(lang, "ratingTitle")}</h1>
        {me.role === "curator" && <CuratorTabs lang={lang} active="/rating" />}
        <p className="mt-3 text-ink-soft">{t(lang, "ratingHint")}</p>

        {me.role === "student" && !can(await getTier(me.id), "pro") ? (
          <p className="card mt-5 p-4">
            {t(lang, "planReqPro")}{" "}
            <Link href="/plans?feature=pro" className="font-semibold underline underline-offset-4">
              {t(lang, "planChoose")}
            </Link>
          </p>
        ) : !groupOf ? (
          <p className="card mt-5 p-4">
            {t(lang, "ratingNoGroup")}{" "}
            <Link href="/me" className="font-semibold underline underline-offset-4">
              {t(lang, "navMe")}
            </Link>
          </p>
        ) : rows.length === 0 ? (
          <p className="mt-5 text-ink-soft">{t(lang, "ratingEmpty")}</p>
        ) : (
          <ol className="rise card mt-5 divide-y divide-rule" style={{ animationDelay: "120ms" }}>
            {rows.map((r, i) => (
              <li key={r.id} className={`flex items-center gap-3 px-4 py-3 ${r.me ? "bg-law-tint" : ""}`}>
                <span className={`w-7 text-right font-serif text-xl font-bold tabular-nums ${i < 3 && r.points > 0 ? "text-law" : "text-muted"}`}>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">
                    {r.name}
                    {r.me && <span className="ml-1.5 text-sm font-normal text-law">({t(lang, "ratingYou")})</span>}
                  </span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-rule" aria-hidden>
                    <span className="block h-full rounded-full bg-law" style={{ width: `${(r.points / top) * 100}%` }} />
                  </span>
                </span>
                <span className="w-14 text-right font-semibold tabular-nums">{t(lang, "ratingPts", { n: r.points })}</span>
              </li>
            ))}
          </ol>
        )}
      </main>
    </>
  );
}
