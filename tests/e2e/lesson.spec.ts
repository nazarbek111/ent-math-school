import { expect, test } from "@playwright/test";
import { expectNoSeriousA11y, registerStudent, setLang, uniqEmail } from "./support/flows";

test.describe("микроурок", () => {
  test("урок: формулы в тексте, разбор по шагам, типичная ошибка, «проверь себя» на сервере", async ({ page, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("lesson"));

    // Первый урок профиля — по спецификации, тема 01
    await page.goto("/course/radicals");
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Разобранные примеры" })).toBeVisible();

    // Формулы отрисованы KaTeX на сервере (без CDN): есть элементы .katex, нет сырых разделителей $
    const katex = page.locator("main .katex").first();
    await expect(katex).toBeVisible();
    await expect(page.locator("main")).not.toContainText("$\\sqrt");

    // Разбор примера по шагам: «следующий шаг» открывает шаги по одному
    const example = page.locator("main [data-example]").first();
    await expect(example).toContainText("Пример 1");
    await expect(example).toContainText("Шаг 1 из");
    await example.getByRole("button", { name: "Следующий шаг" }).click();
    await expect(example).toContainText("Шаг 2 из");

    // Шаг с типичной ошибкой помечен атрибутом data-mistake
    await example.getByRole("button", { name: "Показать все шаги" }).click();
    await expect(example.getByRole("button", { name: "Следующий шаг" })).toHaveCount(0);
    await expect(example.locator("[data-mistake]", { hasText: "Типичная ошибка" }).first()).toBeVisible();

    // «Проверь себя»: три задачи темы из банка, ответ проверяет сервер и открывает разбор
    const selfCheck = page.locator("#selfcheck");
    await expect(selfCheck.getByRole("heading", { name: "Проверь себя" })).toBeVisible();
    await selfCheck.locator("li button").first().click();
    await selfCheck.getByRole("button", { name: "Проверить" }).click();
    await expect(selfCheck.getByRole("button", { name: /Следующий вопрос|Посмотреть результат/ })).toBeVisible();

    await expectNoSeriousA11y(page);
  });
});
