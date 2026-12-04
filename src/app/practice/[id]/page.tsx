import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/header";
import { Quiz } from "@/components/quiz";
import { getAttemptView } from "@/lib/practice";
import { getUserId, getLang } from "@/lib/request-context";

export default async function PracticePage(props: PageProps<"/practice/[id]">) {
  const { id } = await props.params;
  const lang = await getLang();
  const userId = await getUserId();
  const view = userId ? await getAttemptView(id, userId, lang) : null;
  if (!view) notFound();
  // Входной тест сдаётся на своей странице (пачкой), здесь его не показываем
  if (view.mode === "diagnostic") redirect(`/plan/diagnostic/${id}`);

  const back = view.subjectId ? `/s/${view.subjectId}` : "/";
  return (
    <>
      <Header lang={lang} back={back} path={`/practice/${id}`} />
      <main className="mx-auto max-w-2xl px-4">
        <Quiz view={view} lang={lang} />
      </main>
    </>
  );
}
