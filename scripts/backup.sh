#!/bin/sh
# Резервная копия базы SQLite.
# Используется sqlite3 .backup (согласованный снимок, можно при работающем сайте), а не cp живого файла.
# Порядок: снимок → PRAGMA integrity_check → gzip → шифрование (если задан BACKUP_PASSPHRASE)
#          → копия за пределы сервера (если задан S3_BUCKET) → проверка, что файл там совпадает по размеру.
# Старше KEEP_DAYS дней локальные копии удаляются.
#
# Переменные:
#   DATABASE_URL (file:/путь) или DB_PATH; BACKUP_DIR (по умолчанию /data/backups); KEEP_DAYS (14).
#   BACKUP_PASSPHRASE   — пароль шифрования архива (AES-256). Без него архив не шифруется.
#   S3_BUCKET           — имя бакета (S3-совместимое хранилище). Пусто — копия только локально.
#   S3_ENDPOINT         — адрес хранилища (https://...). Пусто — стандартный AWS.
#   S3_REGION           — регион (по умолчанию auto).
#   S3_PREFIX           — папка в бакете (по умолчанию ent-math).
#   AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY — ключи доступа к бакету (читает aws CLI из env).
#   Внимание: отправка без BACKUP_PASSPHRASE запрещена — открытая база за пределы сервера не уходит.
#
# Cron на сервере (раз в сутки в 03:00), из каталога с docker-compose.yml:
#   0 3 * * *  cd /opt/ent-math && docker compose exec -T app /app/scripts/backup.sh >> /var/log/ent-backup.log 2>&1
set -eu

DB_PATH="${DB_PATH:-${DATABASE_URL:-file:/data/app.db}}"
DB_PATH="${DB_PATH#file:}"
BACKUP_DIR="${BACKUP_DIR:-/data/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"
S3_REGION="${S3_REGION:-auto}"
S3_PREFIX="${S3_PREFIX:-ent-math}"

if [ ! -f "$DB_PATH" ]; then
  echo "нет базы: $DB_PATH" >&2
  exit 1
fi
if [ -n "${S3_BUCKET:-}" ] && [ -z "${BACKUP_PASSPHRASE:-}" ]; then
  echo "ОШИБКА: S3_BUCKET задан, а BACKUP_PASSPHRASE пуст. Открытую копию за пределы сервера не отправляем." >&2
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
FILE="$OUT.gz"

if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  # Пароль передаём через окружение (не в аргументах командной строки — их видно в ps)
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$FILE" -out "$FILE.enc" -pass env:BACKUP_PASSPHRASE
  rm -f "$FILE"
  FILE="$FILE.enc"
fi

if [ -n "${S3_BUCKET:-}" ]; then
  if ! command -v aws >/dev/null 2>&1; then
    echo "ОШИБКА: для отправки нужен aws CLI (пакет awscli)" >&2
    exit 1
  fi
  NAME=$(basename "$FILE")
  KEY="$S3_PREFIX/$NAME"
  ENDPOINT_ARG=""
  [ -n "${S3_ENDPOINT:-}" ] && ENDPOINT_ARG="--endpoint-url $S3_ENDPOINT"
  # shellcheck disable=SC2086
  aws s3 cp "$FILE" "s3://$S3_BUCKET/$KEY" --region "$S3_REGION" $ENDPOINT_ARG --only-show-errors
  # Проверка: в хранилище лежит файл того же размера
  LOCAL_SIZE=$(wc -c < "$FILE" | tr -d ' ')
  # shellcheck disable=SC2086
  REMOTE_SIZE=$(aws s3api head-object --bucket "$S3_BUCKET" --key "$KEY" --region "$S3_REGION" $ENDPOINT_ARG --query ContentLength --output text)
  if [ "$LOCAL_SIZE" != "$REMOTE_SIZE" ]; then
    echo "копия в хранилище не совпадает по размеру: локально $LOCAL_SIZE, в хранилище $REMOTE_SIZE" >&2
    exit 1
  fi
  echo "копия отправлена: s3://$S3_BUCKET/$KEY ($REMOTE_SIZE байт)"
fi

find "$BACKUP_DIR" \( -name 'app-*.db.gz' -o -name 'app-*.db.gz.enc' \) -mtime +"$KEEP_DAYS" -delete
echo "резервная копия: $FILE (локально хранится $KEEP_DAYS дн.)"
