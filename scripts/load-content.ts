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
  // Один предмет может лежать в нескольких файлах (ручной набор + банк). Их id не должны пересекаться,
  // а общие сущности — совпадать: сид записывает предмет и темы по одному разу на каждый файл.
  const subjectOwner = new Map<string, { file: string; json: string }>();
  const topicOwner = new Map<string, { file: string; json: string }>();
  const contextOwner = new Map<string, string>();

  for (const file of files) {
    const raw = JSON.parse(readFileSync(path.join(CONTENT_DIR, file), "utf8"));
    const parsed = contentFileSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors.push(`${file}: ${issue.path.join(".")} — ${issue.message}`);
      continue;
    }
    const { subject, topics, contexts } = parsed.data;
    const topicIds = new Set(topics.map((t) => t.id));
    const contextIds = new Set(contexts.map((c) => c.id));

    const prevSubject = subjectOwner.get(subject.id);
    if (!prevSubject) subjectOwner.set(subject.id, { file, json: JSON.stringify(subject) });
    else if (prevSubject.json !== JSON.stringify(subject)) errors.push(`${file}: название предмета «${subject.id}» отличается от ${prevSubject.file}`);
    for (const t of topics) {
      const json = JSON.stringify(t);
      const prev = topicOwner.get(t.id);
      if (!prev) topicOwner.set(t.id, { file, json });
      else if (prev.json !== json) errors.push(`${file}: тема «${t.id}» отличается от той же темы в ${prev.file}`);
    }
    for (const c of contexts) {
      if (contextOwner.has(c.id)) errors.push(`${file}: контекст «${c.id}» уже есть в ${contextOwner.get(c.id)} (контекстные группы объединяются по id)`);
      else contextOwner.set(c.id, file);
    }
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

/** Все файлы одного предмета, объединённые: темы — по id (одинаковые в каждом файле), задания и контексты — все. */
export function subjectContent(files: ContentFile[], subjectId: string): Omit<ContentFile, "subject"> & { subject: ContentFile["subject"] } {
  const own = files.filter((f) => f.subject.id === subjectId);
  if (own.length === 0) throw new Error(`нет файлов предмета «${subjectId}»`);
  const topics = [...new Map(own.flatMap((f) => f.topics).map((t) => [t.id, t] as const)).values()];
  return {
    subject: own[0]!.subject,
    topics,
    contexts: own.flatMap((f) => f.contexts),
    questions: own.flatMap((f) => f.questions),
  };
}
