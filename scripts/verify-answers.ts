import { loadContent } from "./load-content";
import { isBareNumber, verifyNumericAnswer, verifyPairs, verifyZeroPredicate } from "./verify-lib";

/**
 * Пересчитывает ответы вычислением по полю verify и падает при расхождении:
 *  - single: verify.expr — значение равно верному варианту;
 *  - multiple: verify.zero — предикат равен 0 ровно для верных вариантов, верных 1–3;
 *  - matching: verify.pairs — значение выражения равно правой части каждой проверяемой пары.
 * Задания без verify пропускаются и попадают в отчёт.
 */
try {
  const files = loadContent();
  const byType = { single: 0, multiple: 0, matching: 0 };
  let skipped = 0;
  const failures: string[] = [];

  for (const f of files) {
    for (const q of f.questions) {
      if (!q.verify) {
        skipped++;
        continue;
      }
      const v = q.verify;
      if (v.expr !== undefined) {
        if (isBareNumber(v.expr)) {
          failures.push(`${q.id}: verify.expr — голое число «${v.expr}»; ответ нужно вычислить из условия`);
          continue;
        }
        if (q.type !== "single") {
          failures.push(`${q.id}: verify.expr только для single`);
          continue;
        }
        const correct = q.options.find((o) => o.correct);
        if (!correct) {
          failures.push(`${q.id}: нет верного варианта`);
          continue;
        }
        const res = verifyNumericAnswer(v.expr, correct.ru);
        if (!res.ok) failures.push(`${q.id}: ${res.reason}`);
        else byType.single++;
      } else if (v.zero !== undefined) {
        if (q.type !== "multiple") {
          failures.push(`${q.id}: verify.zero только для multiple`);
          continue;
        }
        const res = verifyZeroPredicate(
          v.zero,
          q.options.map((o) => ({ text: o.ru, correct: o.correct })),
        );
        if (!res.ok) failures.push(`${q.id}: ${res.reason}`);
        else byType.multiple++;
      } else if (v.pairs !== undefined) {
        if (q.type !== "matching") {
          failures.push(`${q.id}: verify.pairs только для matching`);
          continue;
        }
        const res = verifyPairs(
          v.pairs,
          (q.pairs ?? []).map((p) => ({ left: p.left.ru, right: p.right.ru })),
        );
        if (!res.ok) failures.push(`${q.id}: ${res.reason}`);
        else byType.matching++;
      }
    }
  }

  const total = byType.single + byType.multiple + byType.matching;
  console.log(
    `\nПроверка ответов вычислением: проверено ${total} (single ${byType.single}, multiple ${byType.multiple}, matching ${byType.matching}), без verify пропущено ${skipped}.`,
  );
  if (failures.length) {
    console.error(`Расхождения:\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log("Все пересчитанные ответы совпадают.");
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
