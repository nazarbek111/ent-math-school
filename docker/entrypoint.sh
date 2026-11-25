#!/bin/sh
# Старт контейнера: схема БД, банк, перенос тем — строго по порядку и без повторного вреда.
#  1) db:push — создаёт и дополняет таблицы. Без --force: если нужна потеря данных, drizzle остановится
#     и контейнер не поднимется (лучше остановиться, чем молча потерять ученика).
#  2) db:seed — банк задач и темы (upsert: повторный запуск обновляет тексты, не дублирует).
#  3) db:migrate-topics — перенос со старых id тем. Повторный запуск — «перенос уже сделан».
set -eu
cd /app
# База должна лежать в томе /data: иначе данные пропадут при пересоздании контейнера.
# Осознанно вынести базу в другое место — ALLOW_NON_VOLUME_DB=1.
case "${DATABASE_URL:-}" in
  file:/data/*) ;;
  *)
    if [ "${ALLOW_NON_VOLUME_DB:-0}" != "1" ]; then
      echo "[start] ОШИБКА: DATABASE_URL=${DATABASE_URL:-<не задан>} не в томе /data. Уберите DATABASE_URL из .env или задайте file:/data/app.db" >&2
      exit 1
    fi
    ;;
esac
echo "[start] 1/3 схема базы: drizzle-kit push"
npx drizzle-kit push
echo "[start] 2/3 банк задач: db:seed"
npm run -s db:seed
echo "[start] 3/3 перенос тем: db:migrate-topics"
npm run -s db:migrate-topics
echo "[start] запуск сайта"
exec "$@"
