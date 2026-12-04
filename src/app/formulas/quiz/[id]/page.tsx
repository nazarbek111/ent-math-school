import { notFound } from "next/navigation";
import { FormulaQuiz } from "@/components/formula-quiz";
import { Header } from "@/components/header";
import { quizView } from "@/lib/formula-trainer";
import { getCurrentUser, getLang } from "@/lib/request-context";

export default async function FormulaQuizPage(props: PageProps<"/formulas/quiz/[id]">) {
  const { id } = await props.params;
  const lang = await getLang();
  const me = await getCurrentUser();
  const view = me ? await quizView(id, { id: me.id, registered: me.registered }, lang) : null;
  if (!view) notFound();

  return (
    <>
      <Header lang={lang} back="/formulas" path={`/formulas/quiz/${id}`} />
      <main className="mx-auto max-w-2xl px-4 pb-10">
        <FormulaQuiz view={view} lang={lang} />
      </main>
    </>
  );
}
