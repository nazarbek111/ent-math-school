import Link from "next/link";
import { redirect } from "next/navigation";
import { FormulaTrainer } from "@/components/formula-trainer";
import { Header } from "@/components/header";
import { trainerSession } from "@/lib/formula-trainer";
import { t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";

export default async function FormulaTrainPage() {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me) redirect("/formulas");
  const session = await trainerSession({ id: me.id, registered: me.registered }, lang);
  const limitReached = session.limit !== null && session.left === 0;

  return (
    <>
      <Header lang={lang} back="/formulas" path="/formulas/train" />
      <main className="mx-auto max-w-xl px-4 pb-10">
        {session.cards.length === 0 ? (
          <div className="card mt-6 p-5">
            <p className="leading-snug">{limitReached ? t(lang, "formulaTrainLimit", { n: session.limit ?? 0 }) : t(lang, "formulaTrainNone")}</p>
            {limitReached && (
              <Link href="/plans" className="mt-4 inline-block font-semibold underline underline-offset-4">
                {t(lang, "plansPageTitle")}
              </Link>
            )}
          </div>
        ) : (
          <div className="mt-3">
            <FormulaTrainer cards={session.cards} lang={lang} limit={session.limit} />
          </div>
        )}
      </main>
    </>
  );
}
