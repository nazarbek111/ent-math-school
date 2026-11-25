import { expect, test } from "@playwright/test";
import { adminLogin, adminLoginForm, createInvite, expectNoSeriousA11y, login, PASSWORD, registerCurator, registerStudent, setLang, uniqEmail } from "./support/flows";

test.describe("регистрация, вход, сброс пароля", () => {
  test("ученик регистрируется и получает пробную неделю Pro", async ({ page, context }) => {
    await setLang(context, "ru");
    const email = uniqEmail("trial");
    await registerStudent(page, email);
    await expect(page.getByText("Пробная неделя")).toBeVisible();
    await expectNoSeriousA11y(page);
  });

  test("куратор регистрируется только по инвайту из админки", async ({ page, context }) => {
    await setLang(context, "ru");
    // Без инвайта — не пускаем
    await page.goto("/register");
    await page.locator('input[name="name"]').fill("Самозванец");
    await page.locator('input[name="email"]').fill(uniqEmail("fake"));
    await page.locator('input[name="password"]').fill(PASSWORD);
    await page.locator('input[name="role"][value="curator"]').check({ force: true });
    await page.locator('input[name="inviteCode"]').fill("NOPE-NOPE-NOPE");
    await page.locator('input[name="adult"][value="yes"]').check({ force: true });
    await page.locator('input[name="consent"]').check({ force: true });
    await page.locator("form button.btn-primary").click();
    await expect(page.getByRole("alert")).toBeVisible();

    // С инвайтом — пускаем
    const inviteCode = await createInvite(page);
    await registerCurator(page, uniqEmail("curator"), inviteCode);
    await expect(page).toHaveURL(/\/curator/);
  });

  test("сброс пароля через ссылку из админки (почта не подключена)", async ({ page, context }) => {
    await setLang(context, "ru");
    const email = uniqEmail("reset");
    await registerStudent(page, email);
    // Выходим из сессии, как посетитель
    await context.clearCookies();
    await setLang(context, "ru");

    await adminLogin(page);
    await page.getByPlaceholder("email ученика или куратора").fill(email);
    await page.getByRole("button", { name: "Сделать ссылку" }).click();
    const link = (await page.locator("p.font-mono").textContent())!.trim();
    expect(link).toContain("/reset?token=");

    await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
    const newPassword = "novyi-parol-5678";
    await page.locator('input[name="password"]').fill(newPassword);
    await page.locator('form:has(input[name="password"]) button.btn-primary').click();
    await expect(page).toHaveURL(/\/login\?reset=1/);
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(newPassword);
    await page.locator("form button.btn-primary").click();
    await expect(page).toHaveURL(/\/(me|$)/);
  });

  test("вход в админку по токену через форму", async ({ page, context }) => {
    await setLang(context, "ru");
    await adminLoginForm(page);
    await expect(page.getByRole("heading", { name: "Тарифы" })).toBeVisible();
  });

  test("доступность: вход и регистрация", async ({ page, context }) => {
    await setLang(context, "ru");
    await page.goto("/login");
    await expectNoSeriousA11y(page);
    await page.goto("/register");
    await expectNoSeriousA11y(page);
  });
});
