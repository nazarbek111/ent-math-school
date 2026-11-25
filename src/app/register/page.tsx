import Link from "next/link";
import { redirect } from "next/navigation";
import { register } from "@/app/auth-actions";
import { Header } from "@/components/header";
import { RoleFields } from "@/components/role-fields";
import { t, type DictKey } from "@/lib/i18n";
import { getCurrentUser, getLang } from "@/lib/request-context";

const ERRORS: Record<string, DictKey> = {
  email_taken: "errEmailTaken",
  bad_code: "errBadCode",
  parent: "errParent",
  curator_adult: "errCuratorAdult",
  bad_invite: "errBadInvite",
};

export default async function RegisterPage(props: PageProps<"/register">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (me?.registered) redirect("/me");
  const { error } = await props.searchParams;
  const errKey: DictKey | null = typeof error === "string" ? (ERRORS[error] ?? "errForm") : null;

  return (
    <>
      <Header lang={lang} path="/register" />
      <main className="mx-auto max-w-sm px-4">
        <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight">{t(lang, "registerTitle")}</h1>
        <form action={register} className="mt-5 space-y-4">
          <label className="block">
            <span className="label">{t(lang, "fieldName")}</span>
            <input name="name" autoComplete="given-name" required minLength={2} maxLength={60} className="field" />
          </label>
          <label className="block">
            <span className="label">{t(lang, "fieldEmail")}</span>
            <input name="email" type="email" autoComplete="email" required className="field" />
          </label>
          <label className="block">
            <span className="label">{t(lang, "fieldPassword")}</span>
            <input name="password" type="password" autoComplete="new-password" required minLength={8} className="field" />
          </label>

          <RoleFields
            labels={{
              role: t(lang, "fieldRole"),
              student: t(lang, "roleStudent"),
              curator: t(lang, "roleCurator"),
              code: t(lang, "fieldCuratorCode"),
              adult: t(lang, "fieldAdult"),
              yes: t(lang, "yes"),
              no: t(lang, "no"),
              parent: t(lang, "parentConsentLabel"),
              invite: t(lang, "fieldInvite"),
              inviteHint: t(lang, "inviteHint"),
            }}
          />

          <label className="flex items-start gap-3 text-sm">
            <input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0" />
            <span>
              {t(lang, "consentLabel")}{" "}
              (
              <Link href="/privacy" target="_blank" className="underline underline-offset-4">
                {t(lang, "privacyLink")}
              </Link>
              )
            </span>
          </label>

          {errKey && (
            <p className="rounded-lg bg-bad-tint px-3 py-2 text-sm text-bad" role="alert">
              {t(lang, errKey)}
            </p>
          )}
          <button className="btn btn-primary w-full">{t(lang, "registerCta")}</button>
        </form>
        <p className="mt-5 text-ink-soft">
          {t(lang, "haveAccount")}{" "}
          <Link href="/login" className="font-semibold text-ink underline underline-offset-4">
            {t(lang, "loginCta")}
          </Link>
        </p>
      </main>
    </>
  );
}
