import type { Browser, BrowserContext, Page } from "@playwright/test";
import { curatorCodeByEmail } from "./db";
import { createInvite, registerCurator, registerStudent, setLang, uniqEmail } from "./flows";

export interface Pair {
  curatorCtx: BrowserContext;
  curator: Page;
  studentCtx: BrowserContext;
  student: Page;
  curatorEmail: string;
  studentEmail: string;
}

/** Куратор (по инвайту) и ученик, привязанный по коду куратора. Ученик на пробной неделе (Pro). */
export async function curatorAndStudent(browser: Browser): Promise<Pair> {
  const adminCtx = await browser.newContext();
  await setLang(adminCtx, "ru");
  const inviteCode = await createInvite(await adminCtx.newPage());
  await adminCtx.close();

  const curatorEmail = uniqEmail("kurator");
  const curatorCtx = await browser.newContext();
  await setLang(curatorCtx, "ru");
  const curator = await curatorCtx.newPage();
  await registerCurator(curator, curatorEmail, inviteCode, "Айдар Куратов");

  const studentEmail = uniqEmail("uchenik");
  const studentCtx = await browser.newContext();
  await setLang(studentCtx, "ru");
  const student = await studentCtx.newPage();
  await registerStudent(student, studentEmail, "Самат Ученов", await curatorCodeByEmail(curatorEmail));
  return { curatorCtx, curator, studentCtx, student, curatorEmail, studentEmail };
}
