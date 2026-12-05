import { expect, test, type Page } from "@playwright/test";
import { attemptQuestions, correctOptionIds, correctPairs, wrongOptionIds } from "./support/db";
import { expectNoSeriousA11y, registerStudent, setLang, uniqEmail } from "./support/flows";

function attemptIdOf(url: string, marker: "/practice/" | "/plan/diagnostic/") {
  return url.split(marker)[1].split(/[?#]/)[0];
}

/** Дата ЕНТ через 40 дней: далеко от границ «от завтра» и «не дальше года». */
/** Дни считаются по Алматы (UTC+5), как в приложении: иначе около полуночи по Алматы дата сдвигается на день. */
function examDateInDays(days: number): string {
  const almatyToday = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [y, m, d] = almatyToday.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Правильные ответы на все задания попытки — через API, как делает интерфейс при нажатии «Проверить». */
async function answerAllCorrectly(page: Page, attemptId: string) {
  for (const q of await attemptQuestions(attemptId)) {
    const body = q.type === "matching" ? { pairs: await correctPairs(q.id) } : { optionIds: await correctOptionIds(q.id) };
    const res = await page.request.post(`/api/attempts/${attemptId}/answer`, { data: { questionId: q.id, ...body } });
    expect(res.status(), `ответ на ${q.id}`).toBe(200);
  }
}

test.describe("план до ЕНТ: регистрация → диагностика → план → день выполнен", () => {
  test("ученик проходит диагностику, ставит дату и цель, закрывает задание дня и видит серию", async ({ page, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("plan"));

    // Главная: следующий шаг нового ученика — входной тест
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Узнай свой балл", level: 1 })).toBeVisible();

    // Диагностика: 20 заданий, потом итог с картой разделов и 3 слабыми темами
    await page.goto("/plan");
    await expect(page.getByRole("heading", { name: "План до ЕНТ", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Пройти тест" }).click();
    await expect(page).toHaveURL(/\/plan\/diagnostic\//);
    const diagId = attemptIdOf(page.url(), "/plan/diagnostic/");
    expect(await attemptQuestions(diagId)).toHaveLength(20);

    // Ответы выбираем как в интерфейсе (черновики): первые 10 верно, остальные — с неверным вариантом (кроме соответствия)
    const qs = await attemptQuestions(diagId);
    for (const [i, q] of qs.entries()) {
      const wrong = i >= 10 && q.type !== "matching";
      const body =
        q.type === "matching"
          ? { pairs: await correctPairs(q.id) }
          : { optionIds: wrong ? (await wrongOptionIds(q.id)).slice(0, 1) : await correctOptionIds(q.id) };
      expect((await page.request.post(`/api/attempts/${diagId}/draft`, { data: { questionId: q.id, ...body } })).status()).toBe(200);
    }

    // Пока тест идёт: ни верно/неверно, ни «Проверить» — как у пробника
    await page.goto(`/plan/diagnostic/${diagId}`);
    await expect(page.getByRole("button", { name: "Завершить тест" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Проверить" })).toHaveCount(0);
    await expect(page.getByText(/^(Верно|Неверно)$/)).toHaveCount(0);

    // Сдача: все 20 отвечены — сразу итог
    await page.getByRole("button", { name: "Завершить тест" }).click();
    await expect(page).toHaveURL(new RegExp(`/plan/diagnostic/${diagId}$`));
    await expect(page.getByRole("heading", { name: "Итог входного теста" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Карта разделов" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "3 слабые темы" })).toBeVisible();
    // Разбор всех 20 заданий, верность видна только теперь
    await expect(page.getByRole("heading", { name: "Разбор заданий" })).toBeVisible();
    await expect(page.getByText(/^(Верно|Неверно)$/)).toHaveCount(20);

    // План: дата ЕНТ и цель (границы цели проверяют юнит-тесты; поле с max блокирует отправку в браузере)
    await page.goto("/plan");
    await page.locator('input[name="examDate"]').fill(examDateInDays(40));
    await page.locator('input[name="targetScore"]').fill("35");
    await page.getByRole("button", { name: "Сохранить" }).click();
    await expect(page.getByText("План сохранён.")).toBeVisible();
    await expect(page.getByText(/До ЕНТ: 40 дней/)).toBeVisible();

    // Задание на сегодня: 10 заданий, отметка выполнения — закрытая попытка
    await page.getByRole("button", { name: "Начать задание" }).click();
    await expect(page).toHaveURL(/\/practice\//);
    const dayId = attemptIdOf(page.url(), "/practice/");
    expect(await attemptQuestions(dayId)).toHaveLength(10);
    await answerAllCorrectly(page, dayId);
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("link", { name: "К плану" }).click();
    await expect(page).toHaveURL(/\/plan\?done=1/);
    await expect(page.getByRole("status").getByText("Задание на сегодня выполнено.")).toBeVisible();
    await expect(page.getByText(/1 день подряд/)).toBeVisible();

    // Повторный заход в тот же день — то же задание, уже выполненное
    await page.goto("/plan?subject=math");
    await expect(page.getByText("Задание на сегодня выполнено.")).toBeVisible();

    await expectNoSeriousA11y(page);
  });
});
