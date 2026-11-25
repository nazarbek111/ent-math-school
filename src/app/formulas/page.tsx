import { GlossaryView, type GTerm } from "@/components/glossary-view";
import { Header } from "@/components/header";
import { t } from "@/lib/i18n";
import { formulas } from "@/lib/reference-data";
import { getLang } from "@/lib/request-context";
import { mathToHtml } from "@/lib/math";


export default async function FormulasPage() {
  const lang = await getLang();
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
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{t(lang, "glossaryTitle")}</h1>
        <GlossaryView terms={terms} branches={branches} lang={lang} />
        <p className="mt-6 text-sm text-muted">{t(lang, "glossaryNote")}</p>
      </main>
    </>
  );
}
