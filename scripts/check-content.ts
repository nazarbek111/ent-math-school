import { readFileSync } from "node:fs";
import path from "node:path";
import { glossarySchema, lessonsSchema } from "../src/lib/content-schema";
import { loadContent } from "./load-content";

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
  console.log(`Уроки: ${l.lessons.length}.`);
}

/** Валидация + отчёт о покрытии: сколько вопросов на тему, сколько с казахским, сколько проверено. */
try {
  const files = loadContent();
  for (const f of files) {
    console.log(`\n${f.subject.nameRu} (${f.questions.length} вопросов)`);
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
