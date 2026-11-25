import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { contentFileSchema, type ContentFile } from "../src/lib/content-schema";

export const CONTENT_DIR = path.resolve(import.meta.dirname, "..", "content", "questions");

/** Читает и валидирует все content/*.json. Бросает понятную ошибку при проблемах. */
export function loadContent(): ContentFile[] {
  const files = readdirSync(CONTENT_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const errors: string[] = [];
  const result: ContentFile[] = [];
  const seenIds = new Set<string>();

  for (const file of files) {
    const raw = JSON.parse(readFileSync(path.join(CONTENT_DIR, file), "utf8"));
    const parsed = contentFileSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors.push(`${file}: ${issue.path.join(".")} — ${issue.message}`);
      continue;
    }
    const topicIds = new Set(parsed.data.topics.map((t) => t.id));
    const contextIds = new Set(parsed.data.contexts.map((c) => c.id));
    for (const q of parsed.data.questions) {
      if (!topicIds.has(q.topic)) errors.push(`${file}: ${q.id} ссылается на несуществующую тему «${q.topic}»`);
      if (q.contextId && !contextIds.has(q.contextId)) errors.push(`${file}: ${q.id} ссылается на несуществующий контекст «${q.contextId}»`);
      if (seenIds.has(q.id)) errors.push(`${file}: повторяющийся id вопроса «${q.id}»`);
      seenIds.add(q.id);
    }
    result.push(parsed.data);
  }

  if (errors.length) throw new Error("Ошибки в контенте:\n  " + errors.join("\n  "));
  return result;
}
