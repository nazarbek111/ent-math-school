import { readFileSync } from "node:fs";
import path from "node:path";
import { glossarySchema, lessonsSchema } from "../src/lib/content-schema";
import { loadContent, subjectContent } from "./load-content";
import { evalExpr } from "./verify-lib";

function checkReference() {
  const dir = path.resolve(import.meta.dirname, "..", "content");
  const f = glossarySchema.parse(JSON.parse(readFileSync(path.join(dir, "formulas.json"), "utf8")));
  console.log(`\nСправочник формул: ${f.terms.length} формул в ${f.branches.length} разделах.`);
  const l = lessonsSchema.parse(JSON.parse(readFileSync(path.join(dir, "lessons.json"), "utf8")));
  const formulaIds = new Set(f.terms.map((t) => t.id));
  const bad = l.lessons.flatMap((x) => x.formulas.filter((id) => !formulaIds.has(id)).map((id) => `${x.topic} → ${id}`));
  if (bad.length) {
    console.error(`Уроки ссылаются на несуществующие формулы: ${bad.join(", ")}`);
    process.exit(1);
  }
  checkLessons(l);
  console.log(`Уроки: ${l.lessons.length} (микроуроки по темам спецификации).`);
}

/** Микроуроки: 3 задачи «проверь себя» из банка этой темы; примеры проверяются вычислением (checks). */
function checkLessons(l: ReturnType<typeof lessonsSchema.parse>) {
  const problems: string[] = [];
  const files = loadContent();
  const byId = new Map(files.flatMap((f) => f.questions.map((q) => [q.id, q] as const)));
  for (const x of l.lessons) {
    if (x.selfCheck.length !== 3) problems.push(`${x.topic}: «проверь себя» — нужно ровно 3 задачи, сейчас ${x.selfCheck.length}`);
    for (const id of x.selfCheck) {
      const q = byId.get(id);
      if (!q) problems.push(`${x.topic}: нет задачи ${id} в банке`);
      else if (q.topic !== x.topic) problems.push(`${x.topic}: задача ${id} из другой темы (${q.topic})`);
    }
    x.examples.forEach((ex, i) => {
      for (const c of ex.checks) {
        try {
          const a = evalExpr(c.expr);
          const b = evalExpr(c.value);
          if (Math.abs(a - b) > 1e-9) problems.push(`${x.topic}, пример ${i + 1}: ${c.expr} = ${a}, а ожидалось ${c.value} = ${b}`);
        } catch (e) {
          problems.push(`${x.topic}, пример ${i + 1}: ${(e as Error).message}`);
        }
      }
    });
  }
  if (problems.length) {
    console.error("Ошибки в уроках:\n  " + problems.join("\n  "));
    process.exit(1);
  }
}

/** Валидация + отчёт о покрытии: сколько вопросов на тему, сколько с казахским, сколько проверено. */
try {
  const files = loadContent();
  // Отчёт по предмету, а не по файлу: один предмет может быть в нескольких файлах (ручной набор + банк)
  const subjectIds = [...new Set(files.map((f) => f.subject.id))];
  for (const sid of subjectIds) {
    const f = subjectContent(files, sid);
    const fileCount = files.filter((x) => x.subject.id === sid).length;
    console.log(`\n${f.subject.nameRu} (${f.questions.length} вопросов, файлов: ${fileCount})`);
    for (const t of f.topics) {
      const qs = f.questions.filter((q) => q.topic === t.id);
      const kz = qs.filter((q) => q.prompt.kz && q.explanation.kz && q.options.every((o) => o.kz)).length;
      const verified = qs.filter((q) => q.verifiedAt).length;
      const warn = qs.length < 5 ? "  ← мало вопросов для пилота" : "";
      console.log(`  ${t.nameRu.padEnd(48)} всего ${String(qs.length).padStart(2)} | KZ ${kz} | проверено ${verified}${warn}`);
    }
    const byStatus = Object.groupBy(f.questions, (q) => q.status);
    console.log(
      `  статусы: ${Object.entries(byStatus)
        .map(([s, l]) => `${s}=${l?.length}`)
        .join(", ")}`,
    );
  }
  checkReference();
  console.log("\nКонтент валиден.");
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
