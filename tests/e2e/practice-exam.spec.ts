import { expect, test, type Page } from "@playwright/test";
import { attemptQuestions, correctOptionIds, correctPairs } from "./support/db";
import { expectNoSeriousA11y, registerStudent, setLang, uniqEmail } from "./support/flows";

/** Ответы для пробника из банка: все верные, кроме перечисленных ошибок (по индексу задания). */
async function examPayload(attemptId: string, wrongSingles: number, extraWrongMultiple: boolean) {
  const qs = await attemptQuestions(attemptId);
  let singleSeen = 0;
  let multipleSeen = 0;
  const answers = [];
  for (const q of qs) {
    if (q.type === "matching") {
      const pairs = await correctPairs(q.id);
      answers.push({ questionId: q.id, pairs });
    } else if (q.type === "multiple") {
      const ids = await correctOptionIds(q.id);
      const all = [...ids];
      if (extraWrongMultiple && multipleSeen === 0) all.push(await wrongOptionId(q.id));
      multipleSeen++;
      answers.push({ questionId: q.id, optionIds: all });
    } else {
      const correct = (await correctOptionIds(q.id))[0];
      const wrong = singleSeen < wrongSingles ? await wrongOptionId(q.id) : correct;
      singleSeen++;
      answers.push({ questionId: q.id, optionIds: [wrong] });
    }
  }
  return answers;
}

/** Любой неверный вариант задания (для ошибки в пробнике). */
async function wrongOptionId(questionId: string): Promise<string> {
  const { execute } = await import("./support/db-raw");
  const r = await execute("SELECT id FROM options WHERE question_id = ? AND is_correct = 0 AND pair_role IS NULL LIMIT 1", [questionId]);
  return String(r.rows[0].id);
}

async function startExam(page: Page, subjectLabel: string): Promise<string> {
  await page.goto("/exam");
  const form = page.locator("form").filter({ has: page.locator('input[name="subjectId"]') });
  const card = subjectLabel === "math" ? form.first() : form.last();
  await card.getByRole("button", { name: "Начать пробник" }).click();
  await expect(page).toHaveURL(/\/exam\//);
  return page.url().split("/exam/")[1].split(/[?#]/)[0];
}

async function finishExam(page: Page, attemptId: string, answers: unknown[]) {
  const res = await page.request.post(`/api/attempts/${attemptId}/finish`, { data: { answers } });
  expect(res.ok()).toBe(true);
}

test.describe("практика, ИИ и пробники", () => {
  test("тренировка: неверный ответ → разбор ИИ (мок)", async ({ page, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("practice"));
    await page.goto("/");
    await page.getByRole("button", { name: /Начать: 10 вопросов|Быстрая тренировка/ }).click();
    await expect(page).toHaveURL(/\/practice\//);
    const attemptId = page.url().split("/practice/")[1].split(/[?#]/)[0];

    // Порядок вопросов случайный: вопрос на соответствие или несколько вариантов может оказаться первым.
    // Заранее верно отвечаем на все, что идут раньше первого одиночного (через API), и открываем страницу заново:
    // она откроет первый неотвеченный вопрос — одиночный, с неверным вариантом.
    const qs = await attemptQuestions(attemptId);
    const idx = qs.findIndex((x) => x.type === "single");
    expect(idx).toBeGreaterThanOrEqual(0);
    for (const prev of qs.slice(0, idx)) {
      const body =
        prev.type === "matching" ? { questionId: prev.id, pairs: await correctPairs(prev.id) } : { questionId: prev.id, optionIds: await correctOptionIds(prev.id) };
      const res = await page.request.post(`/api/attempts/${attemptId}/answer`, { data: body });
      expect(res.ok()).toBe(true);
    }
    await page.reload();

    // Выбираем неверный вариант на первом открытом (одиночном) вопросе и проверяем
    const q = qs[idx]!;
    const wrongId = await wrongOptionId(q.id);
    const wrongText = await optionText(wrongId);
    await page.locator("button").filter({ hasText: wrongText }).first().click();
    await page.getByRole("button", { name: "Проверить" }).click();
    await expect(page.getByText("Объяснить с ИИ")).toBeVisible();
    await page.getByRole("button", { name: "Объяснить с ИИ" }).click();
    await expect(page.getByText("МОК-РАЗБОР")).toBeVisible();
    await expectNoSeriousA11y(page);
  });

  test("пробник профиля целиком: соответствие, контекст, баллы по таблице НЦТ", async ({ page, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("exam-profile"));

    // Все верно: 25×1 + 5×1 (контекст) + 5×2 (несколько) + 5×2 (соответствие) = 50
    const full = await startExam(page, "math");
    // Состав по спецификации: 25 одиночных, 5 по контексту (одна группа), 5 «несколько», 5 «соответствие»
    const comp = await attemptQuestions(full);
    expect(comp).toHaveLength(40);
    expect(comp.filter((q) => q.type === "matching")).toHaveLength(5);
    expect(comp.filter((q) => q.type === "multiple")).toHaveLength(5);
    const grouped = comp.filter((q) => q.contextId !== null);
    expect(grouped).toHaveLength(5);
    expect(new Set(grouped.map((q) => q.contextId)).size).toBe(1);
    expect(comp.filter((q) => q.type === "single" && q.contextId === null)).toHaveLength(25);
    await finishExam(page, full, await examPayload(full, 0, false));
    await page.goto(`/result/${full}`);
    await expect(page.locator(".text-6xl").first()).toContainText(/^\s*50\s*\/\s*50/);

    // Ошибка в одном одиночном (−1) и лишний неверный вариант в «несколько» (K−1 верных → 1 балл, −1): 48
    const flawed = await startExam(page, "math");
    await finishExam(page, flawed, await examPayload(flawed, 1, true));
    await page.goto(`/result/${flawed}`);
    await expect(page.locator(".text-6xl").first()).toContainText(/^\s*48\s*\/\s*50/);
  });

  test("пробник грамотности: 10 заданий, переключатель предметов", async ({ page, context }) => {
    await setLang(context, "ru");
    await registerStudent(page, uniqEmail("exam-lit"));
    // Переключатель «Профиль / Грамотность» в курсе
    await page.goto("/course");
    await page.getByRole("link", { name: "Грамотность" }).first().click();
    await expect(page).toHaveURL(/subject=literacy/);

    const lit = await startExam(page, "literacy");
    const qs = await attemptQuestions(lit);
    expect(qs).toHaveLength(10);
    await finishExam(page, lit, await examPayload(lit, 0, false));
    await page.goto(`/result/${lit}`);
    await expect(page.locator(".text-6xl").first()).toContainText(/^\s*10\s*\/\s*10/);
  });
});

async function optionText(optionId: string): Promise<string> {
  const { execute } = await import("./support/db-raw");
  const r = await execute("SELECT text_ru FROM options WHERE id = ?", [optionId]);
  return String(r.rows[0].text_ru);
}
