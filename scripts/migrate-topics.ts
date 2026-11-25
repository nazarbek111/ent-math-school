import { migrateTopicRefs } from "../src/lib/topic-migration";

/**
 * Переносит попытки, прогресс, домашки и вопросы со старых id тем на новые (docs/ent-format.md, раздел 6).
 * Запускать ПОСЛЕ db:push и db:seed: новые темы должны уже быть в БД. Повторный запуск безопасен.
 */
migrateTopicRefs()
  .then((r) => {
    console.log(`Попытки: ${r.attempts}, домашки: ${r.homework}, вопросы: ${r.questions}, строки прогресса: ${r.lessonRows}.`);
    console.log(r.removedTopics.length ? `Удалены старые темы: ${r.removedTopics.join(", ")}` : "Старых тем нет — перенос уже сделан.");
  })
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
