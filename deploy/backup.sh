#!/usr/bin/env bash
# Saves the database to backups/, keeps the last 14 days, and sends a copy to Telegram
# when that is set up. Run daily from cron.
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p backups
file="backups/mozg-$(date +%F).sql.gz"
docker compose -f compose.prod.yaml exec -T db \
  pg_dump -U stalzone --clean --if-exists stalzone_clan | gzip >"$file.tmp"
mv "$file.tmp" "$file"
find backups -name 'mozg-*.sql.gz' -mtime +14 -delete
deploy/send-backup.sh "$file"
