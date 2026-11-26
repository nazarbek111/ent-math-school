import { expect, test, type Page } from "@playwright/test";
import { attemptQuestions, correctOptionIds, correctPairs } from "./support/db";
import { registerStudent, setLang, uniqEmail } from "./support/flows";

/** Перезагрузка страницы (как при возврате из другого приложения на телефоне). */
async function reload(page: Page) {
  await page.reload({ waitUntil: "networkidle" });
}

function toSeconds(mmss: string) {
  const [m, sec] = mmss.split(":").map(Number);
  return m * 60 + sec;
}

function attemptIdOf(url: string, marker: "/practice/" | "/exam/") {
  return url.split(marker)[1].split(/[?#]/)[0];
}

test.describe("возобновление тренировки", () => {
  test("гость: тренировка — перезагрузка и повторный запуск продолжают ту же попытку", async ({ page, context }) => {
    await setLang(context, "ru");
    await page.goto("/");
    // Смешанная тренировка с главной/лендинга: кнопка в форме с mode=mixed
    const startMixed = () => page.locator('form:has(input[name="mode"][value="mixed"])').first().getByRole("button").first();
    await startMixed().click();
    await expect(page).toHaveURL(/\/practice\//);
    const attemptUrl = page.url();
    const attemptId = attemptIdOf(attemptUrl, "/practice/");

    // Первое задание отвечено верно (через API, тип задания не важен)
    const [q1] = await attemptQuestions(attemptId);
    const body = q1.type === "matching" ? { pairs: await correctPairs(q1.id) } : { optionIds: await correctOptionIds(q1.id) };
    const answered = await page.request.post(`/api/attempts/${attemptId}/answer`, { data: { questionId: q1.id, ...body } });
    expect(answered.status()).toBe(200);

    // Перезагрузка посреди тренировки: тот же attempt, открыто второе задание
    await reload(page);
    expect(page.url()).toBe(attemptUrl);
    await expect(page.getByText(/Вопрос 2 из \d+/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Проверить" })).toBeVisible();

    // Возврат на главную и повторный запуск тренировки — не новая попытка, а та же
    await page.goto("/");
    await startMixed().click();
    await expect(page).toHaveURL(attemptUrl);
    await expect(page.getByText(/Вопрос 2 из \d+/)).toBeVisible();
  });

  test("ученик: пробник — 5 выбранных ответов переживают закрытие браузера, таймер продолжается", async ({ page, browser, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("resume-exam"));
    await page.goto("/exam");
    const form = page.locator("form").filter({ has: page.locator('input[name="subjectId"]') });
    await form.first().getByRole("button", { name: "Начать пробник" }).click();
    await expect(page).toHaveURL(/\/exam\//);
    const examUrl = page.url();
    const attemptId = attemptIdOf(examUrl, "/exam/");

    // Пять заданий с обычным выбором (не соответствие): номера в пробнике
    const qs = await attemptQuestions(attemptId);
    const picked = qs.map((q, i) => ({ q, i })).filter(({ q }) => q.type !== "matching").slice(0, 5);
    expect(picked).toHaveLength(5);

    // Ответ API на черновик — только подтверждение: ни верно/неверно, ни баллов
    const [right] = await correctOptionIds(picked[0].q.id);
    const saved = await page.request.post(`/api/attempts/${attemptId}/draft`, { data: { questionId: picked[0].q.id, optionIds: [right] } });
    expect(saved.status()).toBe(200);
    expect(await saved.json()).toEqual({ ok: true });
    // Вариант не из этого задания — отказ
    const bad = await page.request.post(`/api/attempts/${attemptId}/draft`, { data: { questionId: picked[0].q.id, optionIds: [crypto.randomUUID()] } });
    expect(bad.status()).toBe(400);

    // Отмечаем первый вариант в каждом из пяти заданий, переходя по номерам
    for (const [n, { i }] of picked.entries()) {
      if (n > 0 || i > 0) await page.getByRole("button", { name: String(i + 1), exact: true }).click();
      await page.locator("li > button[aria-checked]").first().click();
    }
    await expect(page.getByText(/^5\/\d+$/)).toBeVisible();
    const timerBefore = await page.getByRole("timer").innerText();

    // Закрываем браузер целиком (все куки и хранилище), открываем заново с теми же куками
    const cookies = await context.cookies();
    await context.close();
    const fresh = await browser.newContext();
    await fresh.addCookies(cookies);
    const again = await fresh.newPage();
    await again.goto(examUrl);
    await expect(again.getByText(/^5\/\d+$/)).toBeVisible();
    // Выбор на месте: первое задание отмечено, остальные пройдены по номерам
    for (const { i } of picked) {
      await again.getByRole("button", { name: String(i + 1), exact: true }).click();
      await expect(again.locator("li > button[aria-checked]").first()).toHaveAttribute("aria-checked", "true");
    }
    // Таймер продолжается от серверного дедлайна: показывает меньше, чем до закрытия
    const timerAfter = await again.getByRole("timer").innerText();
    expect(toSeconds(timerAfter)).toBeLessThanOrEqual(toSeconds(timerBefore));

    // Повторный запуск пробника из списка — возвращает ту же попытку, а не новую
    await again.goto("/exam");
    await again.locator("form:has(input[name=\"subjectId\"])").first().getByRole("button", { name: "Начать пробник" }).click();
    await expect(again).toHaveURL(examUrl);
    await fresh.close();
  });
});
