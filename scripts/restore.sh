#!/bin/sh
# Восстановление базы из копии, сделанной backup.sh.
#   scripts/restore.sh <файл app-ГГГГММДД-ЧЧММСС.db.gz>
# Перед запуском остановите сайт: docker compose stop app (иначе запись в базу идёт параллельно).
# Текущая база сохраняется рядом как <база>.before-restore-<время> — ничего не теряется.
# Копия сначала распаковывается и проверяется PRAGMA integrity_check; если не прошла — база не трогается.
set -eu

SRC="${1:-}"
if [ -z "$SRC" ] || [ ! -f "$SRC" ]; then
  echo "использование: restore.sh <копия.db.gz или .db>" >&2
  exit 1
fi
DB_PATH="${DB_PATH:-${DATABASE_URL:-file:/data/app.db}}"
DB_PATH="${DB_PATH#file:}"

TMP=$(mktemp)
trap 'rm -f "$TMP"' EXIT
case "$SRC" in
  *.gz) gunzip -c "$SRC" > "$TMP" ;;
  *) cp "$SRC" "$TMP" ;;
esac
if [ "$(sqlite3 "$TMP" "PRAGMA integrity_check;")" != "ok" ]; then
  echo "копия повреждена — база не изменена" >&2
  exit 1
fi

if [ -f "$DB_PATH" ]; then
  KEEP="$DB_PATH.before-restore-$(date +%Y%m%d-%H%M%S)"
  cp "$DB_PATH" "$KEEP"
  echo "текущая база сохранена: $KEEP"
fi
# .restore заменяет содержимое базы целиком; старые -wal/-shm не должны мешать
rm -f "$DB_PATH-wal" "$DB_PATH-shm"
sqlite3 "$DB_PATH" ".restore '$TMP'"
echo "восстановлено из $SRC в $DB_PATH"
