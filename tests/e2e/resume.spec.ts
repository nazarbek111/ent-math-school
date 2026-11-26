import { expect, test, type Page } from "@playwright/test";
import { attemptQuestions, correctOptionIds } from "./support/db";
import { registerStudent, setLang, uniqEmail } from "./support/flows";

/** Перезагрузка страницы (как при возврате из другого приложения на телефоне). */
async function reload(page: Page) {
  await page.reload({ waitUntil: "networkidle" });
}

function attemptIdOf(url: string, marker: "/practice/" | "/exam/") {
  return url.split(marker)[1].split(/[?#]/)[0];
}

test.describe("возобновление тренировки", () => {
  test("гость: страница урока открывается, перезагрузка и повторное «Решить» продолжают ту же попытку", async ({ page, context }) => {
    await setLang(context, "ru");
    // Гость ни разу не начинал: страница урока с самопроверкой раньше падала с FOREIGN KEY (500)
    const lesson = await page.goto("/course/trig-basics");
    expect(lesson?.status()).toBe(200);

    await page.getByRole("button", { name: "Решить 10 задач по теме" }).click();
    await expect(page).toHaveURL(/\/practice\//);
    const attemptUrl = page.url();
    const attemptId = attemptIdOf(attemptUrl, "/practice/");

    // Отвечаем на первое задание верно и проверяем
    const [q1] = await attemptQuestions(attemptId);
    const [right] = await correctOptionIds(q1.id);
    await page.locator(`button[data-option-id="${right}"]`).click();
    await page.getByRole("button", { name: "Проверить" }).click();
    await expect(page.getByRole("button", { name: "Следующий вопрос" })).toBeVisible();

    // Перезагрузка посреди тренировки: тот же attempt, первое задание с разбором, открыто второе
    await reload(page);
    expect(page.url()).toBe(attemptUrl);
    await expect(page.getByText(/Вопрос 2 из \d+/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Проверить" })).toBeVisible();

    // Возврат на урок и повторное нажатие «Решить» — не новая тренировка, а та же попытка
    await page.goto("/course/trig-basics");
    await page.getByRole("button", { name: "Решить 10 задач по теме" }).click();
    await expect(page).toHaveURL(attemptUrl);
    await expect(page.getByText(/Вопрос 2 из \d+/)).toBeVisible();
  });

  test("ученик: пробник — сохранённый ответ, счётчик и попытка переживают перезагрузку", async ({ page, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("resume-exam"));
    await page.goto("/exam");
    const form = page.locator("form").filter({ has: page.locator('input[name="subjectId"]') });
    await form.first().getByRole("button", { name: "Начать пробник" }).click();
    await expect(page).toHaveURL(/\/exam\//);
    const examUrl = page.url();

    // Варианты пробника — кнопки radio/checkbox; выбираем первый
    const firstOption = page.locator("li > button[aria-checked]").first();
    await firstOption.click();
    await expect(firstOption).toHaveAttribute("aria-checked", "true");
    const counter = page.getByText(/^1\/\d+$/);
    await expect(counter).toBeVisible();

    await reload(page);
    expect(page.url()).toBe(examUrl);
    // Ответ не отправлен, но сохранён в черновике: выбран тот же вариант, счётчик на месте
    await expect(page.locator("li > button[aria-checked]").first()).toHaveAttribute("aria-checked", "true");
    await expect(counter).toBeVisible();

    // Повторный запуск пробника из списка — возвращает ту же попытку, а не новую
    await page.goto("/exam");
    await form.first().getByRole("button", { name: "Начать пробник" }).click();
    await expect(page).toHaveURL(examUrl);
  });
});
