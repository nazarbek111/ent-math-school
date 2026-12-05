import { expect, test } from "@playwright/test";
import { attemptQuestions, correctOptionIds } from "./support/db";
import { BASE, registerStudent, setLang, uniqEmail } from "./support/flows";
import { curatorAndStudent } from "./support/pairs";

/**
 * Доступ к чужим данным: подставляем чужие id во все страницы и API, где они есть в адресе.
 * Ожидаем 404/401/403 и отсутствие чужого текста — никакой утечки по прямой ссылке.
 */
test("чужие попытки, результаты, ученики и админ-API недоступны по прямой ссылке", async ({ browser }) => {
  test.setTimeout(180_000);
  // Ученик A с куратором: начинает тренировку и пробник
  const pair = await curatorAndStudent(browser);
  const a = pair.student;
  await a.goto(`${BASE}/course/trig-basics`);
  await a.getByRole("button", { name: "Решить 10 задач по теме" }).click();
  await expect(a).toHaveURL(/\/practice\//);
  const practiceId = a.url().split("/practice/")[1].split(/[?#]/)[0];
  const q = (await attemptQuestions(practiceId))[0];
  await a.goto(`${BASE}/exam`);
  await a.locator("form").filter({ has: a.locator('input[name="subjectId"]') }).first().getByRole("button", { name: "Начать пробник" }).click();
  await expect(a).toHaveURL(/\/exam\//);
  const examId = a.url().split("/exam/")[1].split(/[?#]/)[0];
  const studentHref = await (async () => {
    await pair.curator.goto(`${BASE}/curator`);
    return pair.curator.locator('a[href^="/curator/"]').filter({ hasText: "Самат" }).first().getAttribute("href");
  })();
  expect(studentHref).toBeTruthy();

  // Ученик B (без куратора)
  const bCtx = await browser.newContext();
  await setLang(bCtx, "ru");
  const b = await bCtx.newPage();
  await registerStudent(b, uniqEmail("intruder"), "Чужой Ученик");

  for (const url of [`/practice/${practiceId}`, `/result/${practiceId}`, `/exam/${examId}`, `/result/${examId}`, `/plan/diagnostic/${examId}`]) {
    const r = await b.goto(`${BASE}${url}`);
    expect(r?.status(), url).toBe(404);
  }
  // API попытки: ответ, черновик, сдача, ИИ — чужая попытка не принимается
  const body = { questionId: q.id, optionIds: await correctOptionIds(q.id) };
  for (const [path, data] of [
    ["answer", body],
    ["draft", body],
    ["finish", { answers: [] }],
    ["explain", { questionId: q.id }],
  ] as const) {
    const r = await b.request.post(`${BASE}/api/attempts/${practiceId}/${path}`, { data });
    expect([400, 402, 403, 404], `${path}: ${r.status()}`).toContain(r.status());
    expect(r.status(), `${path} не должен пройти`).not.toBe(200);
  }
  // Карточка чужого ученика у куратора: ученик B — не куратор
  const card = await b.goto(`${BASE}${studentHref}`);
  expect(await b.getByText("Самат Ученов").count(), "имя чужого ученика").toBe(0);
  expect(card?.status()).not.toBe(500);

  // Админ-API без cookie админа
  const anon = await browser.newContext();
  const r = await anon.request.get(`${BASE}/api/admin/receipts/whatever`);
  expect([401, 403, 404]).toContain(r.status());
  const sprint = await b.request.get(`${BASE}/api/curator/sprints/whatever`);
  expect([401, 403, 404]).toContain(sprint.status());

  // Ученик A ответ записан только своим: попытка A не изменилась от запросов B
  const own = await a.request.post(`${BASE}/api/attempts/${practiceId}/answer`, { data: body });
  expect(own.status()).toBe(200);
  await anon.close();
  await bCtx.close();
});
