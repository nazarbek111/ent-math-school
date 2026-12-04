"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { createLinkCode, getBotUsername, telegramEnabled, unlinkUser } from "@/lib/telegram";
import { createParentCode, PARENT_CODE_COOKIE, unlinkParents } from "@/lib/parent-report";

function fresh() {
  revalidatePath("/", "layout");
}

/** Кнопка «Подключить Telegram»: одноразовый код и переход в бота по deep link. Только ученик. */
export async function connectTelegramAction() {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  if (!telegramEnabled()) redirect("/me");
  const code = await createLinkCode(me.id, await getLang());
  const bot = await getBotUsername();
  if (!code || !bot) redirect("/me?tg=error");
  redirect(`https://t.me/${bot}?start=${code}`);
}

/** Кнопка «Отключить Telegram» в профиле. */
export async function disconnectTelegramAction() {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  await unlinkUser(me.id);
  fresh();
  redirect("/me?tg=off");
}

/**
 * Отчёт родителю: ученик ставит галочку согласия и получает ссылку для родителя.
 * Код — одноразовый, 15 минут; кладём его в httpOnly-cookie, не в адрес страницы.
 */
export async function createParentCodeAction(formData: FormData) {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  if (!telegramEnabled()) redirect("/me?parent=nobot");
  if (formData.get("consent") !== "on") redirect("/me?parent=consent");
  const code = await createParentCode(me.id, await getLang());
  (await cookies()).set(PARENT_CODE_COOKIE, code, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/me",
    maxAge: 15 * 60,
  });
  redirect("/me?parent=ready");
}

/** Отключить всех родителей ученика со стороны сайта. */
export async function unlinkParentsAction() {
  const me = await getCurrentUser();
  if (!me?.registered || me.role !== "student") redirect("/login");
  await unlinkParents(me.id);
  revalidatePath("/", "layout");
  redirect("/me?parent=off");
}
