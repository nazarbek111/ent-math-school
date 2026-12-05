import { expect, test } from "@playwright/test";
import { clientErrorsContaining } from "./support/db";
import { BASE, setLang, uniqEmail, registerStudent } from "./support/flows";

test.describe("эксплуатация", () => {
  test("health: 200 и статус базы", async ({ request }) => {
    const res = await request.get(`${BASE}/api/health`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "ok" });
  });

  test("ошибки браузера принимаются без пользователя; мусор — 400", async ({ request }) => {
    const ok = await request.post(`${BASE}/api/client-errors`, { data: { message: "TypeError: тест", stack: "at x", path: "/practice/0b1c2d3e-0000-4000-8000-000000000001?q=1" } });
    expect(ok.status()).toBe(204);
    const bad = await request.post(`${BASE}/api/client-errors`, { data: { message: "" } });
    expect(bad.status()).toBe(400);
  });

  test("необработанная ошибка в браузере попадает в лог без пользователя", async ({ page, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("boom"));
    await page.goto("/me");
    // Обработчик ошибок вешается при гидратации: ждём, пока клиентский код загрузится
    await page.waitForLoadState("networkidle");
    const marker = `e2e-boom-${Date.now()}`;
    await page.evaluate((m) => setTimeout(() => { throw new Error(m); }, 0), marker);
    await expect.poll(async () => (await clientErrorsContaining(marker)).length, { timeout: 10_000 }).toBeGreaterThan(0);
    const [row] = await clientErrorsContaining(marker);
    expect(row!.path).toBe("/me");
  });
});
