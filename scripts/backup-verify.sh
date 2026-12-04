#!/bin/sh
# Проверка копии БЕЗ записи в рабочую базу: расшифровать, распаковать, PRAGMA integrity_check.
#   BACKUP_PASSPHRASE=... scripts/backup-verify.sh <копия.db.gz.enc>
# Запускать раз в месяц на отдельной машине или во временном каталоге — так проверяется, что копии открываются.
# Код выхода 0 — копия пригодна; иначе — 1.
set -eu

SRC="${1:-}"
if [ -z "$SRC" ] || [ ! -f "$SRC" ]; then
  echo "использование: backup-verify.sh <копия>" >&2
  exit 1
fi
TMP=$(mktemp)
PLAIN=$(mktemp)
trap 'rm -f "$TMP" "$PLAIN"' EXIT
case "$SRC" in
  *.enc)
    if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
      echo "копия зашифрована: задайте BACKUP_PASSPHRASE" >&2
      exit 1
    fi
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$SRC" -out "$PLAIN" -pass env:BACKUP_PASSPHRASE || { echo "не удалось расшифровать: неверный пароль или повреждён файл" >&2; exit 1; }
    gunzip -c "$PLAIN" > "$TMP"
    ;;
  *.gz) gunzip -c "$SRC" > "$TMP" ;;
  *) echo "ожидается .db.gz или .db.gz.enc" >&2; exit 1 ;;
esac
if [ "$(sqlite3 "$TMP" "PRAGMA integrity_check;")" != "ok" ]; then
  echo "копия повреждена" >&2
  exit 1
fi
TABLES=$(sqlite3 "$TMP" "SELECT count(*) FROM sqlite_master WHERE type='table';")
echo "копия пригодна: таблиц $TABLES, PRAGMA integrity_check = ok"
