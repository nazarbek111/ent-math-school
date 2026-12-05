import { inArray, and, eq, notInArray } from "drizzle-orm";
import { db, schema } from "../src/lib/db";
import { buildOptionRows } from "../src/lib/option-rows";
import { loadContent } from "./load-content";

const { subjects, topics, questions, options } = schema;

async function main() {
  const files = loadContent();
  const now = new Date().toISOString();
  let qCount = 0;

  for (const f of files) {
    const s = f.subject;
    await db
      .insert(subjects)
      .values(s)
      .onConflictDoUpdate({ target: subjects.id, set: { nameRu: s.nameRu, nameKz: s.nameKz, sortOrder: s.sortOrder } });

    for (const [i, t] of f.topics.entries()) {
      const row = { ...t, subjectId: s.id, sortOrder: i };
      await db.insert(topics).values(row).onConflictDoUpdate({ target: topics.id, set: row });
    }

    const contexts = new Map(f.contexts.map((c) => [c.id, c]));
    for (const q of f.questions) {
      const ctx = q.contextId ? contexts.get(q.contextId) : undefined;
      const row = {
        id: q.id,
        topicId: q.topic,
        type: q.type,
        difficulty: q.difficulty,
        contextId: q.contextId ?? null,
        stimulusRu: ctx?.stimulusRu ?? null,
        stimulusKz: ctx?.stimulusKz ?? null,
        promptRu: q.prompt.ru,
        promptKz: q.prompt.kz ?? null,
        explanationRu: q.explanation.ru,
        explanationKz: q.explanation.kz ?? null,
        stepsJson: q.steps ? JSON.stringify(q.steps) : null,
        figureJson: q.figure ? JSON.stringify(q.figure) : null,
        sourceTitle: q.source.title,
        sourceUrl: q.source.url ?? null,
        legalRef: q.source.legalRef ?? null,
        verifiedAt: q.verifiedAt ?? null,
        reviewNote: q.reviewNote ?? null,
        status: q.status,
        updatedAt: now,
      };
      await db.insert(questions).values(row).onConflictDoUpdate({ target: questions.id, set: row });

      // id варианта — случайный UUID, чтобы по нему нельзя было угадать верный ответ.
      // При повторной загрузке переиспользуем id по позиции — старые ответы пользователей не ломаются.
      const existing = await db.select().from(options).where(eq(options.questionId, q.id));
      const optRows = buildOptionRows(q, existing, () => crypto.randomUUID());
      for (const o of optRows) await db.insert(options).values(o).onConflictDoUpdate({ target: options.id, set: o });
      await db.delete(options).where(
        and(
          eq(options.questionId, q.id),
          notInArray(
            options.id,
            optRows.map((o) => o.id),
          ),
        ),
      );
      qCount++;
    }
  }

  // Вопросы, удалённые из JSON, не удаляем (на них могут быть ответы), а снимаем с показа
  const allIds = files.flatMap((f) => f.questions.map((q) => q.id));
  const stale = await db.select({ id: questions.id }).from(questions).where(notInArray(questions.id, allIds));
  if (stale.length) {
    await db
      .update(questions)
      .set({ status: "draft", updatedAt: now })
      .where(
        inArray(
          questions.id,
          stale.map((s) => s.id),
        ),
      );
    console.log(`Снято с публикации (нет в JSON): ${stale.map((s) => s.id).join(", ")}`);
  }

  const subjectCount = new Set(files.map((f) => f.subject.id)).size;
  console.log(`Загружено: ${subjectCount} предмета из ${files.length} файлов, ${qCount} вопросов.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
