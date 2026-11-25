import { loadContent } from "./load-content";
import { verifyNumericAnswer } from "./verify-lib";

/**
 * Пересчитывает верный ответ для задач с полем verify.expr и падает при расхождении
 * с отмеченным верным вариантом. Задачи без verify пропускаются (и показываются в отчёте).
 */
try {
  const files = loadContent();
  let checked = 0;
  let skipped = 0;
  const failures: string[] = [];

  for (const f of files) {
    for (const q of f.questions) {
      if (!q.verify) {
        skipped++;
        continue;
      }
      checked++;
      if (q.type !== "single") {
        failures.push(`${q.id}: verify поддерживается только для type=single`);
        continue;
      }
      const correct = q.options.find((o) => o.correct);
      if (!correct) {
        failures.push(`${q.id}: нет верного варианта`);
        continue;
      }
      const res = verifyNumericAnswer(q.verify.expr, correct.ru);
      if (!res.ok) failures.push(`${q.id}: ${res.reason}`);
    }
  }

  console.log(`\nПроверка ответов вычислением: проверено ${checked}, без verify пропущено ${skipped}.`);
  if (failures.length) {
    console.error(`Расхождения:\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log("Все пересчитанные ответы совпадают.");
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
