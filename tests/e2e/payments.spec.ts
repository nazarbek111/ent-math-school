import { expect, test, type Page } from "@playwright/test";
import { expireSubscriptions, userIdByEmail } from "./support/db";
import { adminLogin, BASE, expectNoSeriousA11y, registerStudent, setLang, uniqEmail } from "./support/flows";

/** Минимальный «чек»: настоящая сигнатура PNG и немного данных. Сервер проверяет содержимое, а не расширение. */
const PNG = { name: "chek.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489", "hex") };
/** Не картинка, но с расширением .png — должна быть отклонена. */
const FAKE = { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("4d5a90000300000004000000ffff0000", "hex") };
const PDF = { name: "chek.pdf", mimeType: "application/pdf", buffer: Buffer.from("255044462d312e340a25e2e3cfd3", "hex") };

/** Карточка тарифа «С куратором» на странице тарифов (цена 12 990 ₸). */
function proCard(page: Page) {
  return page.locator("li").filter({ hasText: "12 990" }).filter({ has: page.getByRole("button", { name: "Оплатить" }) });
}

/** Карточка «Самостоятельно» (2 990 ₸). Цену не используем: «2 990» входит в «12 990»; «Самостоятельно» есть и в составе Pro. */
function starterCard(page: Page) {
  return page
    .locator("li")
    .filter({ hasText: "Для тех, кто умеет заниматься сам" })
    .filter({ has: page.getByRole("button", { name: "Оплатить" }) });
}

/** Оплата с кодом: на странице заказа показываем код и номер Kaspi, возвращаем id заказа из адреса. */
async function startPayment(page: Page, plan: "pro" | "starter"): Promise<{ id: string; code: string }> {
  await page.goto("/plans");
  const card = plan === "pro" ? proCard(page) : starterCard(page);
  await card.getByRole("checkbox").check();
  // Без галочки номера не выдаём: кнопка не отправит форму (required)
  await card.getByRole("button", { name: "Оплатить" }).click();
  await expect(page).toHaveURL(/\/plans\/pay\/[0-9a-f-]{36}$/);
  const id = page.url().split("/plans/pay/")[1]!;
  const code = (await page.getByText(/^DP-[A-HJ-NP-Z2-9]{6}$/).textContent())!.trim();
  await expect(page.getByText("+77011234567")).toBeVisible();
  return { id, code };
}

test.describe("оплата Kaspi: от номера до подтверждения", () => {
  test("ученик получает номер, грузит чек, админ подтверждает, тариф и уведомление у ученика", async ({ browser }) => {
    const ctx = await browser.newContext();
    await setLang(ctx, "ru");
    const page = await ctx.newPage();
    const email = uniqEmail("pay-ok");
    await registerStudent(page, email);
    await expireSubscriptions(await userIdByEmail(email));

    // 1. Номер: «Оплатить» без согласия с офертой не отправляет форму
    await page.goto("/plans");
    await expect(proCard(page).getByRole("button", { name: "Оплатить" })).toBeVisible();
    await page.getByRole("link", { name: "Оферта" }).first().click();
    await expect(page.getByRole("heading", { name: "Оферта" })).toBeVisible();
    await expect(page.getByText("ЧЕРНОВИК", { exact: false })).toBeVisible();

    const { id, code } = await startPayment(page, "pro");
    expect(code).toMatch(/^DP-/);
    await expectNoSeriousA11y(page);

    // 2. Чек: поддельный файл отклоняется, настоящий PNG принимается
    await page.locator('input[type="file"]').setInputFiles(FAKE);
    await page.getByRole("button", { name: "Отправить чек" }).click();
    await expect(page.getByText("Нужен чек в формате jpg, png или pdf.")).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(PNG);
    await page.getByRole("button", { name: "Отправить чек" }).click();
    await expect(page.getByText("Чек получен и отправлен на проверку.")).toBeVisible();
    await expect(page.getByText("Чек на проверке. Тариф включится сразу после подтверждения.")).toBeVisible();

    // Чек не виден ученику по прямой ссылке и не отдаётся без админской cookie
    const guest = await browser.newContext();
    const denied = await guest.request.get(`${BASE}/api/admin/receipts/${id}`);
    expect(denied.status()).toBe(404);
    await guest.close();

    // 3. Админ: очередь, чек открывается, подтверждение
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await adminLogin(admin);
    await admin.goto("/admin#payments");
    const row = admin.locator("li").filter({ hasText: code });
    await expect(row).toBeVisible();
    await expect(row.getByRole("link", { name: "Открыть чек" })).toHaveAttribute("href", `/api/admin/receipts/${id}`);
    const receipt = await adminCtx.request.get(`${BASE}/api/admin/receipts/${id}`);
    expect(receipt.status()).toBe(200);
    expect(receipt.headers()["content-type"]).toBe("image/png");
    expect(receipt.headers()["cache-control"]).toContain("no-store");

    await row.getByRole("button", { name: "Подтвердить" }).click();
    await expect(admin.getByText("Оплата подтверждена, тариф включён.")).toBeVisible();

    // 4. Ученик: статус, тариф и уведомление в центре
    await page.goto(`/plans/pay/${id}`);
    await expect(page.getByText("Оплата подтверждена, тариф включён.")).toBeVisible();
    await page.goto("/plans");
    await expect(page.getByText("С куратором", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Оплачено/)).toBeVisible();

    await page.goto("/notifications");
    await expect(page.getByText(/Оплата подтверждена: тариф «С куратором» до/)).toBeVisible();
    await expectNoSeriousA11y(page);

    await adminCtx.close();
    await ctx.close();
  });

  test("отказ с причиной, повторный чек, подтверждение, возврат закрывает тариф", async ({ browser }) => {
    const ctx = await browser.newContext();
    await setLang(ctx, "ru");
    const page = await ctx.newPage();
    const email = uniqEmail("pay-back");
    await registerStudent(page, email);
    await expireSubscriptions(await userIdByEmail(email));

    const { id, code } = await startPayment(page, "starter");
    await page.locator('input[type="file"]').setInputFiles(PDF);
    await page.getByRole("button", { name: "Отправить чек" }).click();
    await expect(page.getByText("Чек на проверке.", { exact: false })).toBeVisible();

    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await adminLogin(admin);
    await admin.goto("/admin#payments");
    const row = admin.locator("li").filter({ hasText: code });
    await row.getByPlaceholder("Причина, например: не видно сумму").fill("не видно сумму");
    await row.getByRole("button", { name: "Отклонить" }).click();
    await expect(admin.getByText("Чек отклонён, ученик получил причину.")).toBeVisible();

    // Ученик видит причину и грузит другой чек
    await page.goto(`/plans/pay/${id}`);
    await expect(page.getByText("Оплату не приняли: не видно сумму. Загрузите чек заново.")).toBeVisible();
    // После отказа чек уже был — кнопка называется «Заменить чек»
    await page.locator('input[type="file"]').setInputFiles(PNG);
    await page.getByRole("button", { name: "Заменить чек" }).click();
    await expect(page.getByText("Чек на проверке.", { exact: false })).toBeVisible();

    await admin.goto("/admin#payments");
    await admin.locator("li").filter({ hasText: code }).getByRole("button", { name: "Подтвердить" }).click();
    await expect(admin.getByText("Оплата подтверждена, тариф включён.")).toBeVisible();
    await page.goto("/plans");
    await expect(page.getByText(/Оплачено/)).toBeVisible();

    // Возврат: тариф закрывается, прогресс остаётся
    await admin.goto("/admin#payments");
    const done = admin.locator("li").filter({ hasText: code });
    await done.getByRole("button", { name: "Оформить возврат" }).click();
    await expect(admin.getByText("Возврат оформлен, тариф закрыт.")).toBeVisible();

    await page.goto(`/plans/pay/${id}`);
    await expect(page.getByText("Оплата возвращена, тариф закрыт.")).toBeVisible();
    await page.goto("/notifications");
    await expect(page.getByText("Оплата возвращена, тариф закрыт")).toBeVisible();

    await adminCtx.close();
    await ctx.close();
  });
});
