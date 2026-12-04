import { notFound, redirect } from "next/navigation";
import { ExamRunner } from "@/components/exam-runner";
import { Header } from "@/components/header";
import { getAttemptView } from "@/lib/practice";
import { getUserId, getLang } from "@/lib/request-context";

export default async function ExamPage(props: PageProps<"/exam/[id]">) {
  const { id } = await props.params;
  const lang = await getLang();
  const userId = await getUserId();
  const view = userId ? await getAttemptView(id, userId, lang) : null;
  if (!view || view.mode !== "exam" || !view.deadlineAt) notFound();
  if (view.finished) redirect(`/result/${id}`);

  return (
    <>
      <Header lang={lang} back="/exam" path={`/exam/${id}`} />
      <main className="mx-auto max-w-3xl px-4">
        {/* serverNow — чтобы таймер не зависел от неправильных часов на телефоне */}
        <ExamRunner view={view} lang={lang} serverNow={Date.now()} doneHref={`/result/${id}`} />
      </main>
    </>
  );
}
