import { Header } from "@/components/header";
import { SchoolLanding } from "@/components/school-landing";
import { getLang } from "@/lib/request-context";

export default async function SchoolPage(props: PageProps<"/school">) {
  const lang = await getLang();
  const { lead, plan } = await props.searchParams;
  return (
    <>
      <Header lang={lang} path="/school" wide />
      <SchoolLanding lang={lang} leadState={lead === "sent" || lead === "error" ? lead : undefined} plan={typeof plan === "string" ? plan : undefined} />
    </>
  );
}
