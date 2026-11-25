import { expect, test } from "@playwright/test";
import { expectNoSeriousA11y, setLang } from "./support/flows";

test.describe("витрина и тарифы", () => {
  test("цены и бесплатные задачи совпадают на витрине и в /plans", async ({ page, context }) => {
    await setLang(context, "ru");
    await page.goto("/school");
    for (const price of ["2 990 ₸", "12 990 ₸", "29 990 ₸"]) await expect(page.getByText(price).first()).toBeVisible();
    await expect(page.getByText("Решить 10 задач бесплатно")).toBeVisible();

    await page.goto("/plans");
    for (const price of ["2 990 ₸", "12 990 ₸", "29 990 ₸"]) await expect(page.getByText(price).first()).toBeVisible();
    await expect(page.getByText("10 задач в день", { exact: false })).toBeVisible();
  });

  test("заявка с витрины принимается", async ({ page, context }) => {
    await setLang(context, "ru");
    await page.goto("/school#lead");
    await page.locator('input[name="name"]').first().fill("Айгерим");
    await page.locator('input[name="phone"]').first().fill("+77011234567");
    await page.locator('input[name="consent"]').first().check({ force: true });
    await page.locator('form:has(input[name="phone"]) button').first().click();
    await expect(page).toHaveURL(/lead=sent/);
  });

  test("доступность: витрина, тарифы — без серьёзных нарушений", async ({ page, context }) => {
    await setLang(context, "ru");
    for (const url of ["/school", "/plans"]) {
      await page.goto(url);
      await expectNoSeriousA11y(page);
    }
  });

  test("фокус с клавиатуры виден на главной и витрине", async ({ page, context }) => {
    await setLang(context, "ru");
    for (const url of ["/school", "/login"]) {
      await page.goto(url);
      for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
      const visible = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return false;
        const cs = getComputedStyle(el);
        return cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 || cs.boxShadow !== "none";
      });
      expect(visible, `фокус на ${url}`).toBe(true);
    }
  });

  test("неизвестный адрес — страница 404 в стиле проекта", async ({ page, context }) => {
    await setLang(context, "ru");
    const res = await page.goto("/no-such-page-404");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Страница не найдена" })).toBeVisible();
  });
});
