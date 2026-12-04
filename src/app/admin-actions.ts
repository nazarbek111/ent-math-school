"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { createInvite, disableCurator, issueAuthToken } from "@/lib/accounts";
import { PLAN_IDS, type PlanId } from "@/lib/plans";
import { findUserForPlan, grantPlan } from "@/lib/subscriptions";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { publicUrl } from "@/lib/mail";
import { isAdmin } from "@/lib/request-context";
import { approvePayment, refundPayment, rejectPayment } from "@/lib/payments";

export type InviteState = { code?: string; expiresAt?: string; error?: string } | null;
export type ResetState = { link?: string; email?: string; error?: string } | null;

/** Админка работает только по ADMIN_TOKEN (cookie), поэтому каждое действие проверяет его заново. */
async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin");
}

/** Инвайт куратора. Код показывается один раз — в базе только хэш. */
export async function createInviteAction(_prev: InviteState, _formData: FormData): Promise<InviteState> {
  if (!(await isAdmin())) return { error: "Нет доступа: войдите в админку заново." };
  const { code, expiresAt } = await createInvite();
  revalidatePath("/admin");
  return { code, expiresAt: expiresAt.toISOString() };
}

/**
 * Одноразовая ссылка сброса пароля для ученика или куратора — когда почта не подключена.
 * Ссылка показывается админу один раз, передаёт её ученик лично.
 */
export async function createResetLinkAction(_prev: ResetState, formData: FormData): Promise<ResetState> {
  if (!(await isAdmin())) return { error: "Нет доступа: войдите в админку заново." };
  const email = String(formData.get("email") ?? "")
    .toLowerCase()
    .trim()
    .slice(0, 120);
  if (!email) return { error: "Укажи email." };
  const [u] = await db.select({ id: schema.users.id, disabledAt: schema.users.disabledAt }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (!u) return { error: "Аккаунт с таким email не найден." };
  if (u.disabledAt) return { error: "Аккаунт отключён." };
  const token = await issueAuthToken(u.id, "reset");
  return { email, link: publicUrl(`/reset?token=${token}`) };
}

export async function disableCuratorAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "").slice(0, 64);
  if (id) await disableCurator(id);
  revalidatePath("/admin");
  redirect("/admin#curators");
}

const grantSchema = z.object({
  who: z.string().trim().min(1).max(200),
  plan: z.enum(PLAN_IDS),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/**
 * Выдать или продлить тариф ученику вручную (оплата пока вне сайта).
 * Конец — последний день по Алматы. Куратор подписку не получает: у него и так полный доступ.
 */
export async function grantPlanAction(formData: FormData) {
  await requireAdmin();
  const parsed = grantSchema.safeParse({
    who: formData.get("who"),
    plan: formData.get("plan"),
    endDate: formData.get("endDate"),
  });
  if (!parsed.success) redirect("/admin?plan=bad#plans");
  const user = await findUserForPlan(parsed.data.who);
  if (!user || user.role !== "student") redirect("/admin?plan=nouser#plans");
  const ok = await grantPlan(user.id, parsed.data.plan as PlanId, parsed.data.endDate);
  revalidatePath("/admin");
  redirect(ok ? "/admin?plan=ok#plans" : "/admin?plan=bad#plans");
}

/** Подтвердить оплату: тариф включается (или продлевается) автоматически; ученик получает уведомления. */
export async function approvePaymentAction(formData: FormData) {
  await requireAdmin();
  const r = await approvePayment(String(formData.get("id") ?? "").slice(0, 64));
  revalidatePath("/admin");
  redirect(`/admin?pay=${r.ok ? "approved" : r.error}#payments`);
}

/** Отклонить чек с причиной для ученика. */
export async function rejectPaymentAction(formData: FormData) {
  await requireAdmin();
  const r = await rejectPayment(String(formData.get("id") ?? "").slice(0, 64), String(formData.get("reason") ?? ""));
  revalidatePath("/admin");
  redirect(`/admin?pay=${r.ok ? "rejected" : r.error}#payments`);
}

/** Возврат: статус «возвращено», тариф этого платежа закрывается сейчас. */
export async function refundPaymentAction(formData: FormData) {
  await requireAdmin();
  const r = await refundPayment(String(formData.get("id") ?? "").slice(0, 64));
  revalidatePath("/admin");
  redirect(`/admin?pay=${r.ok ? "refunded" : r.error}#payments`);
}
