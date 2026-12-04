import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Header } from "@/components/header";
import { uploadReceiptAction } from "@/app/payment-actions";
import { formatDate, t, type DictKey } from "@/lib/i18n";
import { canUploadReceipt } from "@/lib/payment-rules";
import { kaspiPhone, paymentFor, paymentsEnabled } from "@/lib/payments";
import { formatPriceKzt, PLAN_IDS } from "@/lib/plans";
import { getCurrentUser, getLang } from "@/lib/request-context";

const ERRORS: Record<string, DictKey> = {
  empty: "payErrEmpty",
  too_big: "payErrTooBig",
  type: "payErrType",
  closed: "payErrClosed",
  storage: "payErrStorage",
  not_found: "payErrNotFound",
};

const PLAN_NAME: Record<(typeof PLAN_IDS)[number], DictKey> = { starter: "planStarterName", pro: "planProName", vip: "planVipName" };

export default async function PayPage(props: PageProps<"/plans/pay/[id]">) {
  const { id } = await props.params;
  const { error, sent } = await props.searchParams;
  const lang = await getLang();
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  const p = await paymentFor(me.id, id);
  if (!p) notFound();

  const phone = kaspiPhone();
  const errKey = typeof error === "string" ? ERRORS[error] : undefined;
  const uploadable = canUploadReceipt(p.status);
  const action = uploadReceiptAction.bind(null, p.id);

  const statusLine =
    p.status === "awaiting_receipt"
      ? t(lang, "payStatusAwaiting")
      : p.status === "on_review"
        ? t(lang, "payStatusReview")
        : p.status === "paid"
          ? t(lang, "payStatusPaid")
          : p.status === "rejected"
            ? t(lang, "payStatusRejected", { reason: p.rejectReason ?? "" })
            : t(lang, "payStatusRefunded");

  return (
    <>
      <Header lang={lang} back="/plans" path="/plans" title={t(lang, "payTitle")} />
      <main className="mx-auto max-w-xl px-4 pb-10">
        <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight">{t(lang, "payTitle")}</h1>
        <p className="mt-1 text-ink-soft">
          {t(lang, PLAN_NAME[p.plan])} · {formatPriceKzt(p.amountKzt)}
        </p>

        {errKey && (
          <p className="card mt-4 border-bad p-4 text-bad" role="alert">
            {t(lang, errKey)}
          </p>
        )}
        {sent === "1" && (
          <p className="card mt-4 p-4" role="status">
            {t(lang, "payUploaded")}
          </p>
        )}

        <section className="card mt-4 space-y-3 p-4">
          <p className="font-semibold">{statusLine}</p>
          {p.status === "paid" && p.reviewedAt && <p className="text-sm text-muted">{formatDate(p.reviewedAt.getTime(), lang)}</p>}
          {p.status !== "paid" && p.status !== "refunded" && (
            <>
              {phone && paymentsEnabled() ? (
                <>
                  <p>
                    {t(lang, "payStepAmount", { amount: formatPriceKzt(p.amountKzt) })}
                  </p>
                  <p>
                    <span className="text-muted">{t(lang, "payPhoneLabel")}: </span>
                    <span className="font-semibold tabular-nums">{phone}</span>
                  </p>
                  <p className="leading-relaxed">{t(lang, "payCodeNote", { code: p.code })}</p>
                  <p>
                    <span className="text-muted">{t(lang, "payCodeLabel")}: </span>
                    <span className="text-2xl font-semibold tracking-wider tabular-nums">{p.code}</span>
                  </p>
                </>
              ) : (
                <p className="text-muted">{t(lang, "payOffline")}</p>
              )}
            </>
          )}
        </section>

        {uploadable && phone && (
          <form action={action} className="card mt-4 space-y-3 p-4" encType="multipart/form-data">
            <p className="leading-snug">{t(lang, "payStepReceipt")}</p>
            <label className="block">
              <span className="sr-only">{t(lang, "payReceiptLabel")}</span>
              <input
                type="file"
                name="receipt"
                required
                accept="image/jpeg,image/png,application/pdf"
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-rule file:px-3 file:py-2"
              />
            </label>
            <button className="btn btn-primary w-full">{p.receiptPath ? t(lang, "payReplace") : t(lang, "payUpload")}</button>
          </form>
        )}

        <p className="mt-5 text-sm">
          <Link href="/plans" className="underline underline-offset-4">
            {t(lang, "payBack")}
          </Link>
        </p>
      </main>
    </>
  );
}
