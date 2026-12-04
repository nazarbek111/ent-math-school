import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/header";
import { SprintRunner } from "@/components/sprint-runner";
import { sprintForStudent } from "@/lib/sprint";
import { getCurrentUser, getLang } from "@/lib/request-context";

export default async function SprintPage(props: PageProps<"/sprint/[id]">) {
  const { id } = await props.params;
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect(`/login?next=sprint/${encodeURIComponent(id)}`);
  const result = await sprintForStudent(id, { id: me.id, role: me.role, curatorId: me.curatorId }, lang);
  if (!result.ok) {
    // Без тарифа Pro — на экран тарифов; чужая или несуществующая пятиминутка — 404
    if (result.error === "plan_required") redirect("/plans?feature=pro");
    notFound();
  }

  return (
    <>
      <Header lang={lang} back="/" path={`/sprint/${id}`} />
      <main className="mx-auto max-w-2xl px-4 pb-10">
        <SprintRunner view={result.view} lang={lang} />
      </main>
    </>
  );
}
