import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { expectNoSeriousA11y } from "./support/flows";
import { curatorAndStudent } from "./support/pairs";

async function closeAll(...contexts: BrowserContext[]) {
  for (const c of contexts) await c.close();
}

test.describe("куратор и ученик", () => {
  test("домашка: куратор выдаёт всем, ученик видит и начинает", async ({ browser }) => {
    const { curatorCtx, curator, studentCtx, student } = await curatorAndStudent(browser);
    await curator.goto("/curator/homework");
    await curator.getByRole("button", { name: "Выдать домашку" }).click();
    await expect(curator.getByText("Домашка выдана", { exact: false }).or(curator.locator("ul li").first())).toBeVisible();

    await student.goto("/");
    await expect(student.getByRole("button", { name: "Сделать" }).or(student.getByRole("link", { name: "Сделать" })).first()).toBeVisible();
    await student.getByRole("button", { name: "Сделать" }).or(student.getByRole("link", { name: "Сделать" })).first().click();
    await expect(student).toHaveURL(/\/practice\//);
    await closeAll(curatorCtx, studentCtx);
  });

  test("чат: сообщения в обе стороны", async ({ browser }) => {
    const { curatorCtx, curator, studentCtx, student } = await curatorAndStudent(browser);
    await student.goto("/me");
    await student.locator('textarea[name="text"]').fill("Не понимаю задачи на проценты");
    await student.getByRole("button", { name: "Отправить" }).click();
    await expect(student).toHaveURL(/chat=sent/);

    const studentId = await studentIdFrom(curator);
    await curator.goto(`/curator/${studentId}`);
    await expect(curator.getByText("Не понимаю задачи на проценты")).toBeVisible();
    await curator.locator('textarea[name="text"]').fill("Разберём на эфире");
    await curator.getByRole("button", { name: "Отправить" }).click();
    // Ждём, пока сообщение сохранится: иначе ученик откроет /me раньше записи (гонка, а не данные)
    await expect(curator.getByText("Разберём на эфире")).toBeVisible();

    await student.goto("/me");
    await expect(student.getByText("Разберём на эфире")).toBeVisible();
    await closeAll(curatorCtx, studentCtx);
  });

  test("эфир и рейтинг: эфир виден ученику, ученик в рейтинге группы", async ({ browser }) => {
    const { curatorCtx, curator, studentCtx, student } = await curatorAndStudent(browser);
    const date = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await curator.goto("/curator/live");
    await curator.locator('input[name="title"]').fill("Разбор: логарифмы");
    await curator.locator('input[name="date"]').fill(date);
    await curator.locator('input[name="url"]').fill("https://meet.example.com/e2e-lesson");
    await curator.getByRole("button", { name: "Добавить эфир" }).click();

    await student.goto("/");
    await expect(student.getByText("Разбор: логарифмы")).toBeVisible();

    await student.goto("/rating");
    await expect(student.getByText("Самат")).toBeVisible();
    await expectNoSeriousA11y(student);
    await closeAll(curatorCtx, studentCtx);
  });
});

/** id ученика берём из ссылки на карточку на странице куратора. */
async function studentIdFrom(curator: Page): Promise<string> {
  await curator.goto("/curator");
  const hrefs = await curator.locator("a[href]").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
  const card = hrefs.find((h) => /^\/curator\/[0-9a-f-]{36}$/.test(h));
  if (!card) throw new Error("нет карточки ученика на /curator");
  return card.split("/").pop()!;
}
