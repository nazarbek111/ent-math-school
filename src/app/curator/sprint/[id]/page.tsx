import { notFound, redirect } from "next/navigation";
import { CuratorTabs } from "@/components/curator-tabs";
import { Header } from "@/components/header";
import { SprintMonitor } from "@/components/sprint-monitor";
import { t } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { sprintForCurator } from "@/lib/sprint";

export default async function CuratorSprintPage(props: PageProps<"/curator/sprint/[id]">) {
  const { id } = await props.params;
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "curator") redirect("/curator");
  const payload = await sprintForCurator(me.id, id, lang);
  if (!payload) notFound();

  return (
    <>
      <Header lang={lang} path="/curator/sprint" />
      <main className="mx-auto max-w-3xl px-4 pb-10">
        <h1 className="rise mt-3 font-serif text-3xl font-bold tracking-tight">{t(lang, "curatorTitle")}</h1>
        <CuratorTabs lang={lang} active="/curator/sprint" />
        <SprintMonitor initial={payload} lang={lang} />
      </main>
    </>
  );
}
