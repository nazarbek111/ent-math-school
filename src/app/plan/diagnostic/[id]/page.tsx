import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/header";
import { P_POINTS, plural, t, type DictKey, type Lang } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { diagnosticResult } from "@/lib/study-plan";

const BAND_STYLE = {
  unknown: "bg-rule text-muted",
  weak: "bg-bad-tint text-bad",
  mid: "bg-pending-tint text-pending",
  strong: "bg-good-tint text-good",
} as const;

function bandLabel(band: keyof typeof BAND_STYLE, lang: Lang): string {
  const key: DictKey = band === "unknown" ? "levelNew" : band === "weak" ? "levelWeak" : band === "mid" ? "levelOk" : "levelStrong";
  return t(lang, key);
}

export default async function DiagnosticResultPage(props: PageProps<"/plan/diagnostic/[id]">) {
  const { id } = await props.params;
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/login?next=plan");
  const res = await diagnosticResult(me.id, id);
  if (!res) notFound();

  return (
    <>
      <Header lang={lang} back="/plan" path={`/plan/diagnostic/${id}`} />
      <main className="mx-auto max-w-2xl px-4 pb-24">
        <h1 className="mt-6 font-serif text-2xl font-medium">{t(lang, "planDiagResultTitle")}</h1>
        {!res.finished ? (
          <>
            <p className="mt-3 text-sm text-muted">{t(lang, "planDiagUnfinished")}</p>
            <Link href="/plan" className="mt-4 inline-block underline underline-offset-4">
              {t(lang, "planNav")}
            </Link>
          </>
        ) : (
          <>
            <section className="card mt-6 p-5">
              <p className="text-3xl font-semibold tabular-nums">
                {res.score} <span className="text-base font-normal text-muted">/ {res.max} {plural(lang, res.max, P_POINTS)}</span>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted">{t(lang, "planDiagResultText", { score: res.score, max: res.max })}</p>
            </section>

            <section className="card mt-6 p-5" aria-labelledby="map-title">
              <h2 id="map-title" className="font-serif text-lg font-medium">{t(lang, "planSectionsTitle")}</h2>
              <ul className="mt-3 divide-y divide-rule">
                {res.sections.map((s) => (
                  <li key={s.topicId} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 truncate">{lang === "kz" ? s.nameKz : s.nameRu}</span>
                    <span className="flex shrink-0 items-center gap-2 tabular-nums text-muted">
                      <span>
                        {s.correct}/{s.total}
                      </span>
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${BAND_STYLE[s.band]}`}>{bandLabel(s.band, lang)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card mt-6 p-5" aria-labelledby="weak-title">
              <h2 id="weak-title" className="font-serif text-lg font-medium">{t(lang, "planWeakTitle")}</h2>
              {res.weak.length ? (
                <ul className="mt-3 space-y-2">
                  {res.weak.map((w) => (
                    <li key={w.topicId} className="text-sm">
                      {lang === "kz" ? w.nameKz : w.nameRu}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-muted">{t(lang, "planWeakEmpty")}</p>
              )}
            </section>

            <Link href="/plan" className="btn btn-primary mt-6 w-full">
              {t(lang, "planNav")}
            </Link>
          </>
        )}
      </main>
    </>
  );
}
