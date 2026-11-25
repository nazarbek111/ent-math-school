import { expect, test } from "@playwright/test";
import { BASE, login, registerStudent, setLang, uniqEmail } from "./support/flows";

const CRON_SECRET = "e2e-cron-secret-0123456789abcdef";

test.describe("аккаунт и cron", () => {
  test("удаление данных: после подтверждения аккаунта больше нет", async ({ page, context }) => {
    await setLang(context, "ru");
    const email = uniqEmail("delete");
    await registerStudent(page, email);
    await page.goto("/me");
    // Без галочки — не удаляем
    await page.getByRole("button", { name: /Удалить/ }).last().click();
    await expect(page).toHaveURL(/error=confirm/);
    await page.goto("/me");
    await page.locator('input[name="confirm"]').check({ force: true });
    await page.getByRole("button", { name: /Удалить/ }).last().click();
    await expect(page).toHaveURL(/deleted=1/);

    await login(page, email);
    await expect(page).toHaveURL(/error=bad/);
  });

  test("cron-напоминания: закрыт без секрета, открыт с секретом, почта не отправляется", async ({ request }) => {
    const none = await request.get(`${BASE}/api/cron/reminders`);
    expect(none.status()).toBe(401);
    const wrong = await request.get(`${BASE}/api/cron/reminders`, { headers: { Authorization: "Bearer wrong-secret-00000000000000" } });
    expect(wrong.status()).toBe(401);
    const ok = await request.get(`${BASE}/api/cron/reminders`, { headers: { Authorization: `Bearer ${CRON_SECRET}` } });
    expect(ok.status()).toBe(200);
    const body = await ok.json();
    expect(body.mail).toBe(false); // почта не подключена в тестах
    expect(body).toHaveProperty("reminders");
  });
});
