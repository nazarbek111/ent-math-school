import { expect, test } from "@playwright/test";
import { attemptQuestions, correctOptionIds, correctPairs, expireSubscriptions, userIdByEmail } from "./support/db";
import { adminLogin, BASE, expectNoSeriousA11y } from "./support/flows";
import { curatorAndStudent } from "./support/pairs";

/** Верный ответ по API под тип задания: одиночное — один вариант, несколько — все верные, соответствие — пары. */
async function answerCorrect(page: import("@playwright/test").Page, attemptId: string, count: number) {
  const qs = await attemptQuestions(attemptId);
  const out: number[] = [];
  for (const q of qs.slice(0, count)) {
    const body =
      q.type === "matching"
        ? { questionId: q.id, pairs: await correctPairs(q.id) }
        : q.type === "multiple"
          ? { questionId: q.id, optionIds: await correctOptionIds(q.id) }
          : { questionId: q.id, optionIds: [(await correctOptionIds(q.id))[0]] };
    const res = await page.request.post(`/api/attempts/${attemptId}/answer`, { data: body });
    out.push(res.status());
  }
  return out;
}

test.describe("тариф: пробная неделя → истечение → платное закрыто, бесплатное работает", () => {
  test("полный сценарий", async ({ browser }) => {
    const { curatorCtx, curator, studentCtx, student, studentEmail } = await curatorAndStudent(browser);
    const studentId = await userIdByEmail(studentEmail);

    await test.step("пробная неделя: домашка выдана", async () => {
      await curator.goto("/curator/homework");
      await curator.getByRole("button", { name: "Выдать домашку" }).click();
      await curator.waitForLoadState("load");
      await student.goto("/");
      await expect(student.getByRole("button", { name: "Сделать" }).or(student.getByRole("link", { name: "Сделать" })).first()).toBeVisible();
    });

    // Тариф закончился (фикстура: как будто неделя прошла)
    await expireSubscriptions(studentId);

    // Ученик: бесплатный уровень, домашка скрыта, чат закрыт
    await student.goto("/me");
    await expect(student.getByText("Бесплатный уровень").first()).toBeVisible();
    await student.locator('textarea[name="text"]').fill("Привет, куратор");
    await student.getByRole("button", { name: "Отправить" }).click();
    await expect(student).toHaveURL(/\/plans\?feature=pro/);

    await student.goto("/");
    await expect(student.getByRole("button", { name: "Сделать" }).or(student.getByRole("link", { name: "Сделать" }))).toHaveCount(0);

    // Пробник: первый бесплатный по математике есть, второй — нет, показываем дату
    await student.goto("/exam");
    await student.locator("form").filter({ has: student.locator('input[name="subjectId"][value="math"]') }).getByRole("button", { name: "Начать пробник" }).click();
    await expect(student).toHaveURL(/\/exam\//);
    await student.goto("/exam");
    const mathStart = student.locator("form").filter({ has: student.locator('input[name="subjectId"][value="math"]') }).getByRole("button", { name: "Начать пробник" });
    await expect(mathStart).toBeDisabled();
    await expect(student.getByText(/Следующий —/).first()).toBeVisible();
    // Прямой переход на экран тарифа с объяснением и датой
    await student.goto("/plans?feature=exam&subject=math");
    await expect(student.getByText(/Следующий —/)).toBeVisible();

    // Задачи: 10 в день бесплатно, 11-я — лимит
    await student.goto("/");
    await student.getByRole("button", { name: /Начать: 10 вопросов|Быстрая тренировка|Сначала просто порешать/ }).click();
    await expect(student).toHaveURL(/\/practice\//);
    const attemptId = student.url().split("/practice/")[1].split(/[?#]/)[0];
    const statuses = await answerCorrect(student, attemptId, 10);
    expect(statuses, "статусы ответов").toEqual(Array(10).fill(200));

    // Вторая попытка того же дня — лимит
    await student.goto("/");
    await student.getByRole("button", { name: /Начать: 10 вопросов|Быстрая тренировка|Сначала просто порешать/ }).click();
    await expect(student).toHaveURL(/\/plans\?feature=limit/);

    // ИИ закрыт (402), чат закрыт; админ выдаёт тариф — всё открывается
    // Разбор ИИ — для одиночного выбора (соответствие пока не объясняется)
    const q0 = (await attemptQuestions(attemptId)).find((q) => q.type === "single")!;
    const aiBlocked = await student.request.post(`/api/attempts/${attemptId}/explain`, { data: { questionId: q0.id } });
    expect(aiBlocked.status()).toBe(402);

    // Куратор видит, что тариф закончился
    await curator.goto("/curator");
    await expect(curator.getByText(/тариф закончился/).first()).toBeVisible();
    await curator.goto(`/curator/${studentId}`);
    await expect(curator.getByText("Тариф ученика закончился.")).toBeVisible();
    await expectNoSeriousA11y(curator);

    // Админ: выдаёт «Самостоятельно» на месяц
    const adminCtx = await browser.newContext();
    const admin = await adminCtx.newPage();
    await adminLogin(admin);
    const end = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    await admin.getByPlaceholder("email ученика или куратора").first();
    await admin.locator('input[name="who"]').fill(studentEmail);
    await admin.locator('select[name="plan"]').selectOption("starter");
    await admin.locator('input[name="endDate"]').fill(end);
    await admin.getByRole("button", { name: "Выдать" }).click();
    await expect(admin.getByText("Тариф выдан.")).toBeVisible();
    await adminCtx.close();

    // Самостоятельно: ИИ открыт (мок), пробник открыт, чат — всё ещё нет
    const ai = await student.request.post(`/api/attempts/${attemptId}/explain`, { data: { questionId: q0.id } });
    expect(ai.status()).toBe(200);
    await student.goto("/me");
    await expect(student.getByText("Самостоятельно").first()).toBeVisible();
    await expect(student.getByText("Пробная неделя")).toHaveCount(0);
    await student.locator('textarea[name="text"]').fill("Ещё раз");
    await student.getByRole("button", { name: "Отправить" }).click();
    await expect(student).toHaveURL(/\/plans\?feature=pro/);

    await student.goto("/exam");
    await expect(student.locator("form").filter({ has: student.locator('input[name="subjectId"][value="math"]') }).getByRole("button", { name: "Начать пробник" })).toBeEnabled();

    await studentCtx.close();
    await curatorCtx.close();
    expect(BASE).toContain("127.0.0.1");
  });
});
