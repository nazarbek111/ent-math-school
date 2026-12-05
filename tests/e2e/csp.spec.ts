import { expect, test } from "@playwright/test";
import { BASE, setLang } from "./support/flows";

/** CSP с nonce: заголовок на каждой странице свой, встроенные скрипты Next с nonce, нарушений CSP в консоли нет, интерфейс оживает. */
test("CSP: nonce на каждый запрос, без 'unsafe-inline' для скриптов, страница работает", async ({ page, context }) => {
  await setLang(context, "ru");
  const violations: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Refused to (execute|load)/i.test(m.text())) violations.push(m.text());
  });

  const r1 = await page.goto(`${BASE}/school`);
  const csp1 = r1!.headers()["content-security-policy"];
  expect(csp1).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(csp1).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  const r2 = await page.goto(`${BASE}/school`);
  expect(r2!.headers()["content-security-policy"]).not.toBe(csp1);

  // Встроенные скрипты несут nonce из заголовка
  const nonce = /'nonce-([^']+)'/.exec(r2!.headers()["content-security-policy"])![1];
  const inline = await page.locator("script:not([src])").evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).nonce));
  expect(inline.length).toBeGreaterThan(0);
  for (const n of inline) expect(n).toBe(nonce);

  // Клиентский код работает: тренировка гостя открывается и отвечает на выбор
  await page.getByRole("button", { name: "Решить 10 задач бесплатно" }).first().click();
  await expect(page).toHaveURL(/\/practice\//);
  await page.locator("button[data-option-id]").first().click();
  await expect(page.getByRole("button", { name: "Проверить" })).toBeEnabled();
  expect(violations).toEqual([]);
});
