#!/bin/sh
# Резервная копия базы SQLite.
# Используется sqlite3 .backup (согласованный снимок, можно при работающем сайте), а не cp живого файла.
# Копия проверяется PRAGMA integrity_check, сжимается и кладётся в BACKUP_DIR. Старше KEEP_DAYS дней — удаляются.
#
# Переменные: DATABASE_URL (file:/путь) или DB_PATH; BACKUP_DIR (по умолчанию /data/backups); KEEP_DAYS (14).
# Cron на сервере (раз в сутки в 03:00), из каталога с docker-compose.yml:
#   0 3 * * *  cd /opt/ent-math && docker compose exec -T app /app/scripts/backup.sh >> /var/log/ent-backup.log 2>&1
# Копии должны лежать и вне сервера: скопируйте BACKUP_DIR (или volume) на другой диск/хост.
set -eu

DB_PATH="${DB_PATH:-${DATABASE_URL:-file:/data/app.db}}"
DB_PATH="${DB_PATH#file:}"
BACKUP_DIR="${BACKUP_DIR:-/data/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"

if [ ! -f "$DB_PATH" ]; then
  echo "нет базы: $DB_PATH" >&2
  exit 1
fi
mkdir -p "$BACKUP_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
OUT="$BACKUP_DIR/app-$STAMP.db"

sqlite3 "$DB_PATH" ".timeout 5000" ".backup '$OUT'"
if [ "$(sqlite3 "$OUT" "PRAGMA integrity_check;")" != "ok" ]; then
  echo "копия не прошла проверку целостности, удалена: $OUT" >&2
  rm -f "$OUT"
  exit 1
fi
gzip -f "$OUT"
find "$BACKUP_DIR" -name 'app-*.db.gz' -mtime +"$KEEP_DAYS" -delete
echo "резервная копия: $OUT.gz (хранится $KEEP_DAYS дн.)"
