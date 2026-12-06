import Link from "next/link";
import { startFormulaQuizAction } from "@/app/formula-actions";
import { GlossaryView, type GTerm } from "@/components/glossary-view";
import { Header } from "@/components/header";
import { IconFormula, IconRepeat } from "@/components/icons";
import { trainerSession } from "@/lib/formula-trainer";
import { P_FORMULAS, plural, t } from "@/lib/i18n";
import { formulas } from "@/lib/reference-data";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { mathToHtml } from "@/lib/math";


export default async function FormulasPage() {
  const lang = await getLang();
  const me = await getCurrentUser();
  const session = me ? await trainerSession({ id: me.id, registered: me.registered }, lang) : null;
  const kz = lang === "kz";
  const branches = formulas.branches.map((b) => ({ id: b.id, name: kz ? b.nameKz : b.nameRu }));
  const terms: GTerm[] = formulas.terms.map((g) => ({
    id: g.id,
    branch: g.branch,
    term: kz ? g.termKz : g.termRu,
    // второй язык — для поиска и как подсказка: ученики часто знают термин только на одном языке
    alt: kz ? g.termRu : g.termKz,
    def: (kz ? g.defKz : g.defRu).replace(/\$/g, ""),
    defHtml: mathToHtml(kz ? g.defKz : g.defRu),
    confuse: g.confuse,
  }));

  return (
    <>
      <Header lang={lang} path="/formulas" />
      <main className="mx-auto max-w-3xl px-4">
        <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{t(lang, "glossaryTitle")}</h1>

        <section className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rise card flex h-full flex-col gap-3 p-4" style={{ animationDelay: "60ms" }}>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-law text-on-accent">
                <IconRepeat className="h-6 w-6" />
              </span>
              <span className="font-serif text-xl font-bold tracking-tight">{t(lang, "formulaHubTrainTitle")}</span>
            </div>
            <p className="text-sm leading-snug text-ink-soft">{t(lang, "formulaHubTrainDesc")}</p>
            {/* CTA прижат к низу: у обеих карточек одна высота и кнопка на одном уровне */}
            <div className="mt-auto">
              {session && session.queueLength > 0 ? (
                <Link href="/formulas/train" className="btn btn-primary press w-full">
                  {t(lang, "formulaTrainCta", { n: session.queueLength, w: plural(lang, session.queueLength, P_FORMULAS) })}
                </Link>
              ) : (
                <p className="text-sm text-muted">
                  {session && session.limit !== null && session.left === 0 ? t(lang, "formulaTrainLimit", { n: session.limit }) : t(lang, "formulaTrainNone")}
                </p>
              )}
            </div>
          </div>

          <div className="rise card flex h-full flex-col gap-3 p-4" style={{ animationDelay: "140ms" }}>
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-law-tint text-law">
                <IconFormula className="h-6 w-6" />
              </span>
              <span className="font-serif text-xl font-bold tracking-tight">{t(lang, "formulaHubQuizTitle")}</span>
            </div>
            <p className="text-sm leading-snug text-ink-soft">{t(lang, "formulaHubQuizDesc")}</p>
            <form action={startFormulaQuizAction} className="mt-auto">
              <button className="btn btn-quiet w-full">{t(lang, "formulaQuizStart")}</button>
            </form>
          </div>
        </section>

        <h2 className="rise mt-8 font-serif text-xl font-bold tracking-tight" style={{ animationDelay: "220ms" }}>{t(lang, "glossaryLabel")}</h2>
        <GlossaryView terms={terms} branches={branches} lang={lang} />
        <p className="mt-6 text-sm text-muted">{t(lang, "glossaryNote")}</p>
      </main>
    </>
  );
}
