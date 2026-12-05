import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { deleteMyData, linkCurator, logout, logoutAll, resendVerification, unlinkCurator } from "@/app/auth-actions";
import { Header } from "@/components/header";
import { AchievementsCard } from "@/components/achievements-card";
import { db, schema } from "@/lib/db";
import { mailEnabled } from "@/lib/mail";
import { formatDateTime, t, type DictKey, type Lang } from "@/lib/i18n";
import { myMistakeTraps } from "@/lib/traps";
import { startTrapAction } from "@/app/plan-actions";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { ChatThread } from "@/components/chat-thread";
import { connectTelegramAction, createParentCodeAction, disconnectTelegramAction, unlinkParentsAction } from "@/app/telegram-actions";
import { cookies } from "next/headers";
import { isParentCodeActive, parentCount, PARENT_CODE_COOKIE } from "@/lib/parent-report";
import { getBotUsername } from "@/lib/telegram";
import { linkFor, telegramEnabled } from "@/lib/telegram";
import { chatMessages, markChatRead } from "@/lib/school";
import { FREE_TASKS_PER_DAY, type PlanId } from "@/lib/plans";
import { activeSubscriptionOf, getTier } from "@/lib/subscriptions";

export default async function MePage(props: PageProps<"/me">) {
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered) redirect("/register");
  const { error, linked, welcome, pending, verified, resent, chat: chatFlag, chat_error: chatError, tg, trap: trapFlag, parent: parentFlag } = await props.searchParams;
  const mail = mailEnabled();
  const needVerify = mail && !me.emailVerified;

  // Открыл профиль — сообщения куратора прочитаны
  const chat = me.role === "student" && me.curatorId ? await chatMessages(me.curatorId, me.id, "student") : [];
  if (me.role === "student" && me.curatorId) await markChatRead(me.curatorId, me.id, "student");

  const [curator] = me.curatorId
    ? await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, me.curatorId)).limit(1)
    : [];

  return (
    <>
      <Header lang={lang} path="/me" />
      <main className="mx-auto max-w-xl px-4">
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{me.name}</h1>
        <p className="mt-1 text-ink-soft">
          {me.email} · {t(lang, me.role === "curator" ? "roleCurator" : "roleStudent")}
        </p>
        {me.role === "student" && <PlanLine lang={lang} userId={me.id} />}
        {me.role === "student" && <AchievementsCard lang={lang} userId={me.id} />}
        {me.role === "student" && <MistakesCard lang={lang} userId={me.id} empty={trapFlag === "empty"} />}
        {me.role === "student" && <ParentCard lang={lang} userId={me.id} flag={typeof parentFlag === "string" ? parentFlag : null} />}
        {welcome && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "welcome")}</p>}
        {verified && <p className="mt-3 rounded-xl bg-good-tint px-3 py-2 text-sm text-good">{t(lang, "verifyDone")}</p>}
        {pending && needVerify && <p className="mt-3 rounded-xl bg-pending-tint px-3 py-2 text-sm text-pending">{t(lang, "welcomeVerify")}</p>}
        {needVerify && (
          <section className="mt-4 rounded-xl bg-pending-tint px-4 py-3 text-sm text-pending">
            <p>{t(lang, "verifyBanner", { email: me.email ?? "" })}</p>
            {resent && <p className="mt-2 font-medium">{t(lang, "resentDone")}</p>}
            {error === "rate" && <p className="mt-2 font-medium">{t(lang, "errRate")}</p>}
            <form action={resendVerification} className="mt-2">
              <button className="min-h-11 font-semibold underline underline-offset-4">{t(lang, "resendCta")}</button>
            </form>
          </section>
        )}

        {me.role === "curator" ? (
          <section className="card mt-5 p-4">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "curatorCodeTitle")}</h2>
            <div className="mt-3 inline-block rounded-xl border-2 border-law px-4 py-2 font-serif text-2xl font-bold tracking-[0.18em] text-law tabular-nums">
              {me.curatorCode}
            </div>
            <p className="mt-3 text-sm text-ink-soft">{t(lang, "curatorCodeHint")}</p>
            <Link href="/curator" className="btn btn-primary mt-4 w-full sm:w-auto">
              {t(lang, "openCurator")}
            </Link>
          </section>
        ) : (
          <section className="card mt-5 p-4">
            <h2 className="font-serif text-xl font-semibold">{t(lang, "myCurator")}</h2>
            {linked && <p className="mt-2 text-sm text-good">{t(lang, "linked")}</p>}
            {curator ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                <span className="text-lg font-medium">{curator.name}</span>
                <form action={unlinkCurator}>
                  <button className="min-h-11 text-sm text-ink-soft underline underline-offset-4">{t(lang, "unlinkCta")}</button>
                </form>
              </div>
            ) : needVerify ? (
              <p className="mt-2 text-sm text-ink-soft">{t(lang, "verifyFirst")}</p>
            ) : (
              <>
                <p className="mt-2 text-sm text-ink-soft">{t(lang, "noCurator")}</p>
                <form action={linkCurator} className="mt-3 flex gap-2">
                  <input name="curatorCode" required maxLength={20} placeholder="K7P2QX" className="field uppercase" autoComplete="off" />
                  <button className="btn btn-primary shrink-0">{t(lang, "linkCta")}</button>
                </form>
                {error === "bad_code" && <p className="mt-2 text-sm text-bad">{t(lang, "errBadCode")}</p>}
                {error === "verify_first" && <p className="mt-2 text-sm text-bad">{t(lang, "verifyFirst")}</p>}
              </>
            )}
          </section>
        )}

        {me.role === "student" && telegramEnabled() && (
          <TelegramCard lang={lang} linked={Boolean(await linkFor(me.id))} tg={tg} />
        )}

        {me.role === "student" && (
          <div className="mt-5">
            {me.curatorId ? (
              <ChatThread lang={lang} viewer="student" messages={chat} sent={chatFlag === "sent"} error={chatError} />
            ) : (
              <p className="text-ink-soft">{t(lang, "chatNoCurator")}</p>
            )}
          </div>
        )}

        <form action={logout} className="mt-4">
          <button className="btn btn-quiet w-full">{t(lang, "logout")}</button>
        </form>
        <form action={logoutAll} className="mt-2">
          <p className="text-center text-xs text-muted">{t(lang, "logoutAllHint")}</p>
          <button className="btn btn-quiet mt-1 w-full">{t(lang, "logoutAll")}</button>
        </form>

        <section className="mt-8 rounded-2xl border border-bad/30 p-4">
          <h2 className="font-semibold">{t(lang, "dataTitle")}</h2>
          <p className="mt-1 text-sm text-ink-soft">{t(lang, "dataBody")}</p>
          <form action={deleteMyData} className="mt-3 space-y-3">
            <label className="flex items-start gap-3 text-sm">
              <input name="confirm" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{t(lang, "deleteConfirm")}</span>
            </label>
            {error === "confirm" && <p className="text-sm text-bad">{t(lang, "errConfirm")}</p>}
            <button className="btn w-full border-[1.5px] border-bad text-bad">{t(lang, "deleteCta")}</button>
          </form>
          <p className="mt-3 text-xs text-muted">
            <Link href="/privacy" className="underline underline-offset-4">
              {t(lang, "privacyLink")}
            </Link>
          </p>
        </section>
      </main>
    </>
  );
}

function TelegramCard({ lang, linked, tg }: { lang: Lang; linked: boolean; tg?: string | string[] }) {
  const flag = Array.isArray(tg) ? tg[0] : tg;
  return (
    <section className="card mt-5 p-4">
      <h2 className="font-serif text-xl font-semibold">{t(lang, "tgTitle")}</h2>
      <p className="mt-2 text-sm font-medium">{t(lang, linked ? "tgOn" : "tgOff")}</p>
      <p className="mt-1 text-sm text-ink-soft">{t(lang, "tgScope")}</p>
      {flag === "error" && <p className="mt-2 text-sm text-bad">{t(lang, "tgBadCode")}</p>}
      {linked ? (
        <form action={disconnectTelegramAction} className="mt-3">
          <button className="btn btn-quiet w-full sm:w-auto">{t(lang, "tgDisconnect")}</button>
        </form>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">{t(lang, "tgHint")}</p>
          <form action={connectTelegramAction} className="mt-3">
            <button className="btn btn-primary w-full sm:w-auto">{t(lang, "tgConnect")}</button>
          </form>
        </>
      )}
    </section>
  );
}

/** Строка «Тариф» в профиле ученика: что сейчас доступно и когда заканчивается. */
async function PlanLine({ lang, userId }: { lang: Lang; userId: string }) {
  const tier = await getTier(userId);
  const active = await activeSubscriptionOf(userId);
  const name = tier === "free" ? t(lang, "planFreeName") : active?.source === "trial" ? t(lang, "planTrialName") : t(lang, PLAN_KEY[tier as PlanId]);
  return (
    <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-sm text-ink-soft">
      <span>
        {t(lang, "planCurrent")}: <span className="font-semibold text-ink">{name}</span>
        {active && <> · {t(lang, "planUntil", { date: formatDateTime(active.endsAt.getTime(), lang) })}</>}
      </span>
      {tier === "free" && <span>({t(lang, "planFreeDesc", { n: FREE_TASKS_PER_DAY })})</span>}
      <Link href="/plans" className="font-semibold underline underline-offset-4">
        {t(lang, "planChoose")}
      </Link>
    </p>
  );
}

const PLAN_KEY = { starter: "planStarterName", pro: "planProName", vip: "planVipName" } as const;

/** Подписи типов ловушек: что ученик сделал не так. Ключи в i18n, на двух языках. */
const TRAP_LABEL: Record<string, DictKey> = { sign: "trapSign", odz: "trapOdz", formula: "trapFormula", calc: "trapCalc", condition: "trapCondition" };
const TRAP_HINT: Record<string, DictKey> = {
  sign: "trapSignHint",
  odz: "trapOdzHint",
  formula: "trapFormulaHint",
  calc: "trapCalcHint",
  condition: "trapConditionHint",
};

/** «Твои частые ошибки»: по типу ловушки, которую ученик выбирал в неверных ответах. Тренировка — по типу. */
async function MistakesCard({ lang, userId, empty }: { lang: Lang; userId: string; empty: boolean }) {
  const rows = (await myMistakeTraps(userId)).filter((r) => r.trap in TRAP_LABEL);
  return (
    <section className="card mt-5 p-4" aria-labelledby="mistakes-title">
      <h2 id="mistakes-title" className="font-serif text-xl font-semibold">{t(lang, "mistakesTitle")}</h2>
      {empty && <p className="mt-2 rounded-lg bg-pending-tint px-3 py-2 text-sm text-pending">{t(lang, "mistakesTrainEmpty")}</p>}
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t(lang, "mistakesEmpty")}</p>
      ) : (
        <ul className="mt-3 divide-y divide-rule">
          {rows.map((r) => (
            <li key={r.trap} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="font-semibold">
                  {t(lang, TRAP_LABEL[r.trap])} <span className="text-sm font-normal text-muted">· {t(lang, "trapTimes", { n: r.count })}</span>
                </div>
                <div className="mt-0.5 text-sm leading-snug text-muted">{t(lang, TRAP_HINT[r.trap])}</div>
              </div>
              <form action={startTrapAction} className="shrink-0">
                <input type="hidden" name="trap" value={r.trap} />
                <button className="btn px-3 py-1 text-sm">{t(lang, "mistakesTrain")}</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Отчёт родителю: согласие ученика → одноразовая ссылка для родителя → еженедельная сводка в Telegram.
 * Карточку не показываем, если Telegram не настроен: без бота отчёт не уйдёт.
 */
async function ParentCard({ lang, userId, flag }: { lang: Lang; userId: string; flag: string | null }) {
  if (!telegramEnabled()) return null;
  const count = await parentCount(userId);
  const code = (await cookies()).get(PARENT_CODE_COOKIE)?.value;
  const active = code ? await isParentCodeActive(code) : false;
  const bot = active ? await getBotUsername() : null;
  const banner: Record<string, { text: DictKey; tone: "good" | "pending" | "bad" }> = {
    consent: { text: "parentNeedConsent", tone: "bad" },
    nobot: { text: "parentNoBot", tone: "bad" },
    ready: { text: "parentReady", tone: "good" },
    off: { text: "parentOff", tone: "pending" },
  };
  const b = flag ? banner[flag] : undefined;
  return (
    <section className="card mt-5 p-4" aria-labelledby="parent-title">
      <h2 id="parent-title" className="font-serif text-xl font-semibold">{t(lang, "parentTitle")}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">{t(lang, "parentText")}</p>
      {b && <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${b.tone === "good" ? "bg-good-tint text-good" : b.tone === "pending" ? "bg-pending-tint text-pending" : "bg-bad-tint text-bad"}`}>{t(lang, b.text)}</p>}
      {active && bot && code ? (
        <div className="mt-4">
          <p className="text-sm">{t(lang, "parentLinkTitle")}</p>
          <a href={`https://t.me/${bot}?start=${code}`} className="btn btn-primary mt-3 w-full" rel="noopener">
            {t(lang, "parentOpenBot")}
          </a>
        </div>
      ) : (
        <form action={createParentCodeAction} className="mt-4">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="consent" required className="mt-1 h-4 w-4" />
            <span>{t(lang, "parentConsent")}</span>
          </label>
          <button className="btn mt-4 w-full">{t(lang, "parentCodeBtn")}</button>
        </form>
      )}
      {count > 0 && (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <span>{t(lang, "parentCount", { n: count })}</span>
          <form action={unlinkParentsAction}>
            <button className="underline underline-offset-4">{t(lang, "parentUnlink")}</button>
          </form>
        </div>
      )}
    </section>
  );
}
