"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser, getLang } from "@/lib/request-context";
import { createLinkCode, getBotUsername, telegramEnabled, unlinkUser } from "@/lib/telegram";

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
