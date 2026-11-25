import formulasJson from "../../content/formulas.json";
import lessonsJson from "../../content/lessons.json";
import { glossarySchema, lessonsSchema } from "@/lib/content-schema";

/** Справочник формул — статичный JSON (формат «разделы + термины»), проверяется при сборке. Ошибка в файле = ошибка сборки. */
export const formulas = glossarySchema.parse(formulasJson);

/** Конспекты уроков. Ссылка на несуществующую формулу — ошибка сборки. */
export const lessons = lessonsSchema
  .superRefine((l, ctx) => {
    const ids = new Set(formulas.terms.map((t) => t.id));
    for (const lesson of l.lessons)
      for (const f of lesson.formulas) if (!ids.has(f)) ctx.addIssue({ code: "custom", message: `урок ${lesson.topic}: нет формулы ${f}` });
  })
  .parse(lessonsJson);

export function getLesson(topicId: string) {
  return lessons.lessons.find((l) => l.topic === topicId) ?? null;
}
