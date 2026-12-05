import AxeBuilder from "@axe-core/playwright";
import { expect, type BrowserContext, type Page } from "@playwright/test";

export const BASE = "http://127.0.0.1:3100";
export const PASSWORD = "parol-e2e-1234";
export const ADMIN_TOKEN = "e2e-admin-token-0123456789abcdef";

let seq = 0;
/** Уникальный email на каждый прогон сценария (база общая, но пересоздаётся перед прогоном). */
export function uniqEmail(prefix: string): string {
  seq += 1;
  return `${prefix}.${Date.now().toString(36)}${seq}@example.com`;
}

/** Язык интерфейса через cookie (по умолчанию в проекте — казахский). */
export async function setLang(context: BrowserContext, lang: "ru" | "kz") {
  await context.addCookies([{ name: "lang", value: lang, url: BASE }]);
}

export async function setTheme(context: BrowserContext, theme: "light" | "dark") {
  await context.addCookies([{ name: "theme", value: theme, url: BASE }]);
}

/** Регистрация ученика (согласие, совершеннолетний). После неё — /me?welcome=1, пробная неделя уже выдана. */
export async function registerStudent(page: Page, email: string, name = "Ученик Тестов", curatorCode?: string) {
  await page.goto("/register");
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="role"][value="student"]').check({ force: true });
  if (curatorCode) await page.locator('input[name="curatorCode"]').fill(curatorCode);
  await page.locator('input[name="adult"][value="yes"]').check({ force: true });
  await page.locator('input[name="consent"]').check({ force: true });
  await page.locator("form button.btn-primary").click();
  await page.waitForURL(/\/me/);
}

/** Регистрация куратора по инвайту (код из админки). */
export async function registerCurator(page: Page, email: string, inviteCode: string, name = "Куратор Тестов") {
  await page.goto("/register");
  await page.locator('input[name="name"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('input[name="role"][value="curator"]').check({ force: true });
  await page.locator('input[name="inviteCode"]').fill(inviteCode);
  await page.locator('input[name="adult"][value="yes"]').check({ force: true });
  await page.locator('input[name="consent"]').check({ force: true });
  await page.locator("form button.btn-primary").click();
  await page.waitForURL(/\/curator/);
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator("form button.btn-primary").click();
}

/**
 * Вход в админку для фикстур: cookie admin = токен (то же, что ставит форма входа).
 * Через форму входим один раз — в тесте входа. Общий лимит входа в админку (5 на IP за 15 минут) не тратим.
 */
export async function adminLogin(page: Page) {
  await page.context().addCookies([{ name: "admin", value: ADMIN_TOKEN, url: BASE }]);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Тарифы" })).toBeVisible();
}

/** Вход в админку через форму с токеном — проверяем, что форма работает. */
export async function adminLoginForm(page: Page) {
  await page.goto("/admin");
  await page.locator('input[name="token"]').fill(ADMIN_TOKEN);
  await page.locator("form button").first().click();
  await expect(page.getByRole("heading", { name: "Тарифы" })).toBeVisible();
}

/** Одноразовый инвайт куратора из админки (показывается один раз). */
export async function createInvite(page: Page): Promise<string> {
  await adminLogin(page);
  await page.getByRole("button", { name: /Создать инвайт/ }).click();
  const code = page.locator("code").first();
  await expect(code).toBeVisible();
  return (await code.textContent())!.trim();
}

/** Нет серьёзных и критичных нарушений доступности (axe). */
export async function expectNoSeriousA11y(page: Page) {
  // Ждём загрузку и непустой <title>: сразу после перехода (серверное действие, redirect) страница может быть ещё пустой.
  // toHaveTitle повторяет проверку, пока заголовок не появится, — не падаем на промежуточном состоянии.
  await page.waitForLoadState("load");
  await expect(page).toHaveTitle(/\S/);
  // Конечное состояние: анимации появления (прозрачность в процессе) не должны давать ложный низкий контраст
  await page.emulateMedia({ reducedMotion: "reduce" });
  const r = await new AxeBuilder({ page }).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  const details = bad.flatMap((v) =>
    v.nodes.map((n) => `${v.impact}: ${v.id} @ ${n.target.join(" ")} :: ${(n.any[0]?.message ?? n.failureSummary ?? "").slice(0, 160)}`),
  );
  expect(details).toEqual([]);
}
