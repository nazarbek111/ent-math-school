import { expect, test } from "@playwright/test";
import { expireSubscriptions, topicWithQuestions, userIdByEmail } from "./support/db";
import { expectNoSeriousA11y, registerStudent, setLang, uniqEmail } from "./support/flows";
import { curatorAndStudent } from "./support/pairs";

test.describe("запросы учителей", () => {
  test("формулы: бесплатно — 10 карточек в день; мини-тест проверяется на сервере", async ({ browser }) => {
    const ctx = await browser.newContext();
    await setLang(ctx, "ru");
    const page = await ctx.newPage();
    const email = uniqEmail("formula");
    await registerStudent(page, email);
    // Регистрация даёт пробную неделю Pro — снимаем её: проверяем бесплатный уровень
    await expireSubscriptions(await userIdByEmail(email));

    await page.goto("/formulas");
    await expect(page.getByRole("heading", { name: "Формулы", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Повторить 10 формул сегодня" })).toBeVisible();
    await expectNoSeriousA11y(page);

    await page.goto("/formulas/train");
    for (let i = 0; i < 10; i++) {
      await page.getByRole("button", { name: "Показать формулу" }).click();
      await expect(page.getByText("Пример", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Знаю", exact: true }).click();
    }
    await expect(page.getByRole("heading", { name: "Сессия окончена" })).toBeVisible();

    // Лимит на сегодня исчерпан: и страница тренажёра, и главная
    await page.goto("/formulas/train");
    await expect(page.getByText(/Бесплатно — 10 карточек в день/)).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("link", { name: /формул сегодня/ })).toHaveCount(0);

    // Мини-тест: пять вопросов, после каждого — верно или неверно и разбор
    await page.goto("/formulas");
    await page.getByRole("button", { name: "Начать мини-тест" }).click();
    await expect(page).toHaveURL(/\/formulas\/quiz\//);
    for (let i = 1; i <= 5; i++) {
      await expect(page.getByText(`${i} / 5`, { exact: true })).toBeVisible();
      await page.locator("ul li button").first().click();
      await expect(page.getByText(/^(Верно|Неверно)$/)).toBeVisible();
      await page.getByRole("button", { name: i < 5 ? "Дальше" : "Итог", exact: true }).click();
    }
    await expect(page.getByText(/Верных: \d из 5/)).toBeVisible();
    await ctx.close();
  });

  test("пятиминутка: куратор запускает, ученик решает с телефона, куратор видит прогресс и итог", async ({ browser }) => {
    const { curatorCtx, curator, studentCtx, student } = await curatorAndStudent(browser);
    const topic = await topicWithQuestions(5);

    await curator.goto("/curator/sprint");
    await curator.locator('select[name="topicId"]').selectOption(topic);
    await curator.getByRole("button", { name: "Запустить на 5 минут" }).click();
    await expect(curator).toHaveURL(/\/curator\/sprint\/[0-9a-f-]+/);
    await expect(curator.getByRole("heading", { name: "Решают сейчас" })).toBeVisible();
    await expectNoSeriousA11y(curator);

    // Ученик видит баннер и решает пять заданий
    await student.goto("/");
    await student.getByRole("link", { name: /Идёт пятиминутка/ }).click();
    await expect(student).toHaveURL(/\/sprint\//);
    const sprintUrl = student.url();
    for (let i = 1; i <= 5; i++) {
      await expect(student.getByText(`Задание ${i} из 5`)).toBeVisible();
      // Пока время идёт, верные ответы и вердикт не показываем
      await expect(student.getByText("Верно", { exact: true })).toHaveCount(0);
      const selects = student.locator("select");
      if (await selects.count()) {
        for (const sel of await selects.all()) await sel.selectOption({ index: 1 });
      } else {
        await student.locator("ul button[aria-pressed]").first().click();
      }
      await student.getByRole("button", { name: "Отправить ответ" }).click();
      await expect(student.getByText("Ответ принят", { exact: false })).toBeVisible();
      if (i < 5) await student.getByRole("button", { name: "Следующее задание" }).click();
    }

    // Куратор видит, кто решает и сколько верных, и процент по заданиям (опрос раз в несколько секунд)
    await expect(curator.getByText("закончил")).toBeVisible({ timeout: 20_000 });
    await expect(curator.getByText(/ответили 1 из 5/).first()).toBeVisible({ timeout: 20_000 });
    await curator.getByRole("button", { name: "Завершить сейчас" }).click();
    await expect(curator.getByText("Завершена")).toBeVisible();

    // После конца — итог и разбор; баннера больше нет
    await student.goto(sprintUrl);
    await expect(student.getByRole("heading", { name: "Пятиминутка окончена" })).toBeVisible();
    await expect(student.getByText(/Верных: \d из 5/)).toBeVisible();
    await expect(student.getByText("Разбор", { exact: false }).first()).toBeVisible();
    await student.goto("/");
    await expect(student.getByRole("link", { name: /Идёт пятиминутка/ })).toHaveCount(0);

    await curatorCtx.close();
    await studentCtx.close();
  });
});
